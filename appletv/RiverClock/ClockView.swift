import SwiftUI
import WebKit

@main
struct RiverClockApp: App {
    var body: some Scene {
        WindowGroup {
            ClockView()
                .ignoresSafeArea()
        }
    }
}

struct ClockView: UIViewRepresentable {
    private let userAgent =
        "RiverClock/1.0 (https://github.com/DWasilewski3/RiverClock; hourly gage-height display)"

    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView(frame: .zero, configuration: WKWebViewConfiguration())
        view.customUserAgent = userAgent
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 11.0 / 255.0, green: 15.0 / 255.0, blue: 20.0 / 255.0, alpha: 1)
        view.scrollView.isScrollEnabled = false
        if let page = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "www") {
            view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
        }
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}
}
