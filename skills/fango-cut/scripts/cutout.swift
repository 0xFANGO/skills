import Foundation
import AVFoundation
import CoreImage
import Vision
import ImageIO
import UniformTypeIdentifiers

let ciContext = CIContext(options: [.useSoftwareRenderer: false])

func makeRequest(quality: String) -> VNGeneratePersonSegmentationRequest {
    let req = VNGeneratePersonSegmentationRequest()
    switch quality {
    case "fast": req.qualityLevel = .fast
    case "balanced": req.qualityLevel = .balanced
    default: req.qualityLevel = .accurate
    }
    req.outputPixelFormat = kCVPixelFormatType_OneComponent8
    return req
}

func normalizeOrigin(_ img: CIImage) -> CIImage {
    let ext = img.extent
    if ext.origin.x == 0 && ext.origin.y == 0 { return img }
    return img.transformed(by: CGAffineTransform(translationX: -ext.origin.x, y: -ext.origin.y))
}

func resizeImage(_ img: CIImage, width: Int, height: Int) -> CIImage {
    let norm = normalizeOrigin(img)
    let sx = CGFloat(width) / norm.extent.width
    let sy = CGFloat(height) / norm.extent.height
    return norm
        .transformed(by: CGAffineTransform(scaleX: sx, y: sy))
        .cropped(to: CGRect(x: 0, y: 0, width: width, height: height))
}

func computeMaskImage(_ input: CIImage, handler: VNSequenceRequestHandler, req: VNGeneratePersonSegmentationRequest) throws -> CIImage {
    try handler.perform([req], on: input)
    guard let obs = req.results?.first as? VNPixelBufferObservation else {
        throw NSError(domain: "cutout", code: 2, userInfo: [NSLocalizedDescriptionKey: "No segmentation mask produced"])
    }
    let maskRaw = CIImage(cvPixelBuffer: obs.pixelBuffer)
    let sx = input.extent.width / maskRaw.extent.width
    let sy = input.extent.height / maskRaw.extent.height
    return maskRaw
        .transformed(by: CGAffineTransform(scaleX: sx, y: sy))
        .transformed(by: CGAffineTransform(translationX: input.extent.origin.x, y: input.extent.origin.y))
        .clampedToExtent()
        .applyingFilter("CIGaussianBlur", parameters: [kCIInputRadiusKey: 0.9])
        .cropped(to: input.extent)
}

func blendWithMask(_ input: CIImage, mask: CIImage) throws -> CIImage {
    let clearBg = CIImage(color: .clear).cropped(to: input.extent)
    guard let blend = CIFilter(name: "CIBlendWithMask", parameters: [
        kCIInputImageKey: input,
        kCIInputBackgroundImageKey: clearBg,
        kCIInputMaskImageKey: mask
    ])?.outputImage else {
        throw NSError(domain: "cutout", code: 3, userInfo: [NSLocalizedDescriptionKey: "CIBlendWithMask failed"])
    }
    return blend.cropped(to: input.extent)
}

func writePng(_ img: CIImage, to url: URL) throws {
    let norm = normalizeOrigin(img)
    guard let cg = ciContext.createCGImage(norm, from: norm.extent) else {
        throw NSError(domain: "cutout", code: 4, userInfo: [NSLocalizedDescriptionKey: "Failed to create CGImage"])
    }
    guard let dest = CGImageDestinationCreateWithURL(url as CFURL, UTType.png.identifier as CFString, 1, nil) else {
        throw NSError(domain: "cutout", code: 5, userInfo: [NSLocalizedDescriptionKey: "Failed to create PNG destination"])
    }
    CGImageDestinationAddImage(dest, cg, nil)
    if !CGImageDestinationFinalize(dest) {
        throw NSError(domain: "cutout", code: 6, userInfo: [NSLocalizedDescriptionKey: "Failed to write PNG"])
    }
}

// Smoothstep alpha cleanup: kills faint translucent ghost halo around moving hands/sleeves
// while preserving clean 1px antialiasing on hair & edges.
@inline(__always)
func cleanAlpha(_ v: Float) -> Float {
    let lo: Float = 0.22
    let hi: Float = 0.80
    if v <= lo { return 0.0 }
    if v >= hi { return 1.0 }
    let t = (v - lo) / (hi - lo)
    return t * t * (3.0 - 2.0 * t)
}

func runFrame(args: [String]) throws {
    guard args.count >= 4 else {
        fputs("usage: cutout frame <in.jpg|png> <out.png> [accurate|balanced|fast] [outW] [outH]\n", stderr)
        exit(1)
    }
    let inUrl = URL(fileURLWithPath: args[2])
    let outUrl = URL(fileURLWithPath: args[3])
    let quality = args.count >= 5 ? args[4] : "accurate"
    let outW = args.count >= 7 ? Int(args[5]) : nil
    let outH = args.count >= 7 ? Int(args[6]) : nil

    guard let raw = CIImage(contentsOf: inUrl, options: [.applyOrientationProperty: true]) else {
        throw NSError(domain: "cutout", code: 1, userInfo: [NSLocalizedDescriptionKey: "Cannot load image \(inUrl.path)"])
    }
    let norm = normalizeOrigin(raw)
    let handler = VNSequenceRequestHandler()
    let req = makeRequest(quality: quality)
    let mask = try computeMaskImage(norm, handler: handler, req: req)
    var segmented = try blendWithMask(norm, mask: mask)
    if let w = outW, let h = outH, w > 0, h > 0 {
        segmented = resizeImage(segmented, width: w, height: h)
    }
    try writePng(segmented, to: outUrl)
}

func runClip(args: [String]) throws {
    guard args.count >= 8 else {
        fputs("usage: cutout clip <in.mp4> <startSec> <endSec> <fps> <outW> <outH> [accurate|balanced|fast]\n", stderr)
        exit(1)
    }
    let inUrl = URL(fileURLWithPath: args[2])
    let startSec = Double(args[3]) ?? 0
    let endSec = Double(args[4]) ?? 1
    let fps = Double(args[5]) ?? 30
    let outW = Int(args[6]) ?? 496
    let outH = Int(args[7]) ?? 882
    let quality = args.count >= 9 ? args[8] : "accurate"

    let asset = AVURLAsset(url: inUrl)
    guard let track = asset.tracks(withMediaType: .video).first else {
        throw NSError(domain: "cutout", code: 10, userInfo: [NSLocalizedDescriptionKey: "No video track"])
    }

    let reader = try AVAssetReader(asset: asset)
    reader.timeRange = CMTimeRange(
        start: CMTime(seconds: max(0, startSec - 0.1), preferredTimescale: 600),
        duration: CMTime(seconds: max(0.05, (endSec - startSec) + 0.25), preferredTimescale: 600)
    )
    let outputSettings: [String: Any] = [
        kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA
    ]
    let trackOut = AVAssetReaderTrackOutput(track: track, outputSettings: outputSettings)
    trackOut.alwaysCopiesSampleData = false
    reader.add(trackOut)
    guard reader.startReading() else {
        throw reader.error ?? NSError(domain: "cutout", code: 11, userInfo: [NSLocalizedDescriptionKey: "AVAssetReader failed"])
    }

    let pref = track.preferredTransform
    let handler = VNSequenceRequestHandler()
    let req = makeRequest(quality: quality)
    let rgbSpace = CGColorSpaceCreateDeviceRGB()
    let graySpace = CGColorSpaceCreateDeviceGray()

    let pixelCount = outW * outH
    let rgbaBytesPerRow = outW * 4
    let frameBytes = rgbaBytesPerRow * outH
    var rgbaBuf = [UInt8](repeating: 0, count: frameBytes)
    var maskByteBuf = [UInt8](repeating: 0, count: pixelCount)
    var prevMask = [Float](repeating: 0, count: pixelCount)
    var hasPrevMask = false

    let totalTargetFrames = max(1, Int(round((endSec - startSec) * fps)))
    var samples: [(Double, CIImage)] = []
    var nextTargetIdx = 0
    var lastRendered: Data? = nil

    func renderStabilizedFrame(_ ciImg: CIImage) throws -> Data {
        let maskFull = try computeMaskImage(ciImg, handler: handler, req: req)
        let rgbResized = resizeImage(ciImg, width: outW, height: outH)
        let maskResized = resizeImage(maskFull, width: outW, height: outH)
        let bounds = CGRect(x: 0, y: 0, width: outW, height: outH)

        rgbaBuf.withUnsafeMutableBytes { ptr in
            ciContext.render(
                rgbResized,
                toBitmap: ptr.baseAddress!,
                rowBytes: rgbaBytesPerRow,
                bounds: bounds,
                format: .RGBA8,
                colorSpace: rgbSpace
            )
        }
        maskByteBuf.withUnsafeMutableBytes { ptr in
            ciContext.render(
                maskResized,
                toBitmap: ptr.baseAddress!,
                rowBytes: outW,
                bounds: bounds,
                format: .L8,
                colorSpace: graySpace
            )
        }

        // Motion-adaptive temporal EMA stabilization + halo cleanup:
        // - Static/slow edges (hair, glasses, torso) blend strongly with prev frame (kills shimmer).
        // - Fast-moving hands (high |curr - prev|) adapt immediately (zero ghost trails).
        if !hasPrevMask {
            for i in 0..<pixelCount {
                let c = Float(maskByteBuf[i]) / 255.0
                prevMask[i] = c
                let a = cleanAlpha(c)
                let base = i * 4
                rgbaBuf[base + 3] = UInt8(max(0, min(255, Int(a * 255.0 + 0.5))))
                if a == 0 {
                    rgbaBuf[base] = 0; rgbaBuf[base + 1] = 0; rgbaBuf[base + 2] = 0
                }
            }
            hasPrevMask = true
        } else {
            for i in 0..<pixelCount {
                let curr = Float(maskByteBuf[i]) / 255.0
                let prev = prevMask[i]
                let diff = abs(curr - prev)
                // Smoothly ramp responsiveness: 0.30 when still -> 0.90 when fast-moving
                let motion = min(1.0, max(0.0, (diff - 0.08) / 0.32))
                let weight: Float = 0.30 + 0.60 * motion
                let smoothed = prev + weight * (curr - prev)
                prevMask[i] = smoothed
                let a = cleanAlpha(smoothed)
                let base = i * 4
                rgbaBuf[base + 3] = UInt8(max(0, min(255, Int(a * 255.0 + 0.5))))
                if a == 0 {
                    rgbaBuf[base] = 0; rgbaBuf[base + 1] = 0; rgbaBuf[base + 2] = 0
                }
            }
        }

        return Data(rgbaBuf)
    }

    while nextTargetIdx < totalTargetFrames, let sb = trackOut.copyNextSampleBuffer() {
        let pts = CMSampleBufferGetPresentationTimeStamp(sb).seconds
        guard let pb = CMSampleBufferGetImageBuffer(sb) else { continue }
        var ci = CIImage(cvPixelBuffer: pb)
        if !pref.isIdentity {
            let t = CGAffineTransform(a: pref.a, b: -pref.b, c: -pref.c, d: pref.d, tx: 0, ty: 0)
            ci = ci.transformed(by: t)
        }
        ci = normalizeOrigin(ci)
        samples.append((pts, ci))
        if samples.count > 2 { samples.removeFirst() }

        while nextTargetIdx < totalTargetFrames {
            let targetT = startSec + Double(nextTargetIdx) / fps
            if pts + (0.5 / fps) < targetT {
                break
            }
            let data = try renderStabilizedFrame(samples.last!.1)
            lastRendered = data
            FileHandle.standardOutput.write(data)
            nextTargetIdx += 1
        }
    }

    while nextTargetIdx < totalTargetFrames {
        if let last = lastRendered {
            FileHandle.standardOutput.write(last)
        } else {
            FileHandle.standardOutput.write(Data(count: frameBytes))
        }
        nextTargetIdx += 1
    }
}


func runFace(args: [String]) throws {
    guard args.count >= 3 else {
        fputs("usage: cutout face <in.jpg|png>\n", stderr)
        exit(1)
    }
    let inUrl = URL(fileURLWithPath: args[2])
    guard let raw = CIImage(contentsOf: inUrl, options: [.applyOrientationProperty: true]) else {
        print("{\"found\":false}")
        return
    }
    let norm = normalizeOrigin(raw)
    let req = VNDetectFaceRectanglesRequest()
    let handler = VNImageRequestHandler(ciImage: norm, options: [:])
    try handler.perform([req])
    let faces = req.results ?? []
    guard let best = faces.max(by: { ($0.boundingBox.width * $0.boundingBox.height) < ($1.boundingBox.width * $1.boundingBox.height) }) else {
        print("{\"found\":false}")
        return
    }
    let b = best.boundingBox
    let x = max(0.0, min(1.0, Double(b.origin.x)))
    let y = max(0.0, min(1.0, Double(1.0 - b.origin.y - b.height)))
    let w = max(0.0, min(1.0 - x, Double(b.width)))
    let h = max(0.0, min(1.0 - y, Double(b.height)))
    let json = String(format: "{\"found\":true,\"x\":%.5f,\"y\":%.5f,\"w\":%.5f,\"h\":%.5f}", x, y, w, h)
    print(json)
}

do {
    let args = CommandLine.arguments
    guard args.count >= 2 else {
        fputs("usage: cutout <frame|clip|face> ...\n", stderr)
        exit(1)
    }
    switch args[1] {
    case "frame": try runFrame(args: args)
    case "clip": try runClip(args: args)
    case "face": try runFace(args: args)
    default:
        fputs("unknown subcommand: \(args[1])\n", stderr)
        exit(1)
    }
} catch {
    fputs("cutout error: \(error.localizedDescription)\n", stderr)
    exit(1)
}
