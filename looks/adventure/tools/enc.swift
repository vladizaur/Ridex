// Turns a list of JPEG frames into an H.264 mp4 at a fixed frame rate (one file per output frame;
// a repeated name holds that picture). macOS only: AVFoundation, no packages and no ffmpeg.
//   swiftc -O enc.swift -o enc && ./enc <list.txt> <out.mp4> <width> <height> <fps>
import AVFoundation
import CoreGraphics
import CoreVideo
import Foundation
import ImageIO

let a = CommandLine.arguments
guard a.count == 6, let W = Int(a[3]), let H = Int(a[4]), let fps = Int32(a[5]) else {
  print("usage: enc <list.txt> <out.mp4> <width> <height> <fps>"); exit(2)
}
let files = try String(contentsOfFile: a[1], encoding: .utf8).split(separator: "\n").map(String.init)
let out = URL(fileURLWithPath: a[2])
try? FileManager.default.removeItem(at: out)

let writer = try AVAssetWriter(outputURL: out, fileType: .mp4)
let input = AVAssetWriterInput(mediaType: .video, outputSettings: [
  AVVideoCodecKey: AVVideoCodecType.h264, AVVideoWidthKey: W, AVVideoHeightKey: H,
  AVVideoCompressionPropertiesKey: [
    AVVideoAverageBitRateKey: 2_400_000,
    AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
    AVVideoMaxKeyFrameIntervalKey: Int(fps) * 2,
  ],
])
input.expectsMediaDataInRealTime = false
let adaptor = AVAssetWriterInputPixelBufferAdaptor(assetWriterInput: input, sourcePixelBufferAttributes: [
  kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA,
  kCVPixelBufferWidthKey as String: W, kCVPixelBufferHeightKey as String: H,
])
writer.add(input)
guard writer.startWriting() else { print("cannot write:", writer.error ?? ""); exit(1) }
writer.startSession(atSourceTime: .zero)

var last: (String, CVPixelBuffer)?
func frame(_ path: String) -> CVPixelBuffer {
  if let l = last, l.0 == path { return l.1 }
  var pb: CVPixelBuffer?
  CVPixelBufferPoolCreatePixelBuffer(nil, adaptor.pixelBufferPool!, &pb)
  let b = pb!
  CVPixelBufferLockBaseAddress(b, [])
  let ctx = CGContext(data: CVPixelBufferGetBaseAddress(b), width: W, height: H, bitsPerComponent: 8,
                      bytesPerRow: CVPixelBufferGetBytesPerRow(b), space: CGColorSpaceCreateDeviceRGB(),
                      bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue)!
  ctx.interpolationQuality = .high
  let src = CGImageSourceCreateWithURL(URL(fileURLWithPath: path) as CFURL, nil)!
  ctx.draw(CGImageSourceCreateImageAtIndex(src, 0, nil)!, in: CGRect(x: 0, y: 0, width: W, height: H))
  CVPixelBufferUnlockBaseAddress(b, [])
  last = (path, b)
  return b
}

for (i, f) in files.enumerated() {
  while !input.isReadyForMoreMediaData { usleep(2000) }
  if !adaptor.append(frame(f), withPresentationTime: CMTime(value: CMTimeValue(i), timescale: fps)) {
    print("append failed at", i, writer.error ?? ""); exit(1)
  }
}
input.markAsFinished()
let done = DispatchSemaphore(value: 0)
writer.finishWriting { done.signal() }
done.wait()
guard writer.status == .completed else { print("failed:", writer.error ?? ""); exit(1) }
print("ok", files.count, "frames")
