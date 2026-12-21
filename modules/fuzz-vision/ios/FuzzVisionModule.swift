import ExpoModulesCore
import ImageIO
import UIKit
import Vision

/// Lee una foto en el teléfono, sin enviarla a ningún lado:
/// - el texto impreso (marca y modelo en el clavijero, el panel o la etiqueta)
/// - qué tipo de objeto es (guitarra, batería, micrófono…) con el clasificador de Apple.
public class FuzzVisionModule: Module {
  public func definition() -> ModuleDefinition {
    Name("FuzzVision")

    AsyncFunction("analyze") { (uri: String) throws -> [String: Any] in
      guard let (cg, orientation) = FuzzVisionModule.load(uri) else {
        throw Exception(name: "ERR_FUZZ_VISION_IMAGE", description: "No se pudo abrir la foto")
      }
      let handler = VNImageRequestHandler(cgImage: cg, orientation: orientation, options: [:])

      let text = VNRecognizeTextRequest()
      text.recognitionLevel = .accurate
      text.usesLanguageCorrection = false // las marcas y los modelos no son palabras del diccionario
      text.minimumTextHeight = 0.012

      let classify = VNClassifyImageRequest()
      #if targetEnvironment(simulator)
      classify.usesCPUOnly = true // el simulador no tiene el motor neuronal
      #endif

      // Cada pedido por separado: si uno falla, el otro igual sirve.
      try? handler.perform([text])
      try? handler.perform([classify])

      let texts: [[String: Any]] = (text.results ?? []).prefix(80).compactMap { obs in
        guard let c = obs.topCandidates(1).first else { return nil }
        return ["text": c.string, "confidence": Double(c.confidence), "height": Double(obs.boundingBox.height)]
      }
      let labels: [[String: Any]] = (classify.results ?? [])
        .filter { $0.confidence > 0.05 }
        .prefix(25)
        .map { ["id": $0.identifier, "confidence": Double($0.confidence)] }
      return ["texts": texts, "labels": labels]
    }
  }

  /// Abre la foto respetando su orientación (las de la cámara vienen rotadas en los metadatos).
  static func load(_ uri: String) -> (CGImage, CGImagePropertyOrientation)? {
    let url: URL? = uri.hasPrefix("file://") ? URL(string: uri) : URL(fileURLWithPath: uri)
    guard let url, let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
    // Achicada a 2048 px: alcanza para leer un logo y es mucho más rápido que 12 MP.
    let opts: [CFString: Any] = [
      kCGImageSourceCreateThumbnailFromImageAlways: true,
      kCGImageSourceThumbnailMaxPixelSize: 2048,
      kCGImageSourceCreateThumbnailWithTransform: true,
    ]
    guard let cg = CGImageSourceCreateThumbnailAtIndex(src, 0, opts as CFDictionary) else { return nil }
    // con WithTransform la miniatura ya viene derecha
    return (cg, .up)
  }
}
