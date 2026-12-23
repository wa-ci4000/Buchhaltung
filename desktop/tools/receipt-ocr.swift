import Foundation
import Vision
import ImageIO
do {
    let bytes = FileHandle.standardInput.readDataToEndOfFile()
    guard let image = CGImageSourceCreateWithData(bytes as CFData, nil),
          let cg = CGImageSourceCreateImageAtIndex(image, 0, nil) else { exit(2) }
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.recognitionLanguages = ["de-DE", "en-US"]
    try VNImageRequestHandler(cgImage: cg).perform([request])
    print((request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n"))
} catch { exit(1) }
