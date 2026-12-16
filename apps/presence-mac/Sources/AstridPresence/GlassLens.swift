import AppKit

/// ADR 0033 amendment: real macOS glass under the ask surface's panes.
///
/// The surface is a transparent web view, and a web view can never sample the
/// desktop behind its panel — so the page paints the *light* (rim, sheen, the
/// highlight that follows the pointer) and the host puts the *glass* itself
/// underneath: one `NSGlassEffectView` per surface the page marks
/// `data-glass-pane`, placed from `{"type":"glass", on, panes:[{x,y,width,
/// height,radius}]}` in page points. Sent on layout change only — never per
/// frame — so typing and resizing stay untouched. macOS 26 is Liquid Glass;
/// earlier systems get `NSVisualEffectView` blurring what is behind the window.
///
/// The lens never takes events: the web view sits above it and keeps focus and
/// typing. Nothing here samples the screen.
final class GlassLens: NSView {
    struct Pane {
        var rect: CGRect
        var radius: CGFloat
    }

    private var views: [NSView] = []
    private var panes: [Pane] = []

    /// True once real Liquid Glass is under the panes (false on the blur fallback).
    private(set) var isNative = false

    override init(frame frameRect: NSRect) {
        super.init(frame: frameRect)
        wantsLayer = true
        layer?.backgroundColor = NSColor.clear.cgColor
    }

    required init?(coder: NSCoder) { nil }

    /// The panes the page wants glass under, in page points (origin top-left).
    func place(_ panes: [Pane]) {
        self.panes = panes
        trim(to: panes.count)
        needsLayout = true
    }

    /// Nothing is on screen (panel closed, another surface): no glass.
    func hide() {
        panes = []
        trim(to: 0)
    }

    private func trim(to count: Int) {
        while views.count > count {
            views.removeLast().removeFromSuperview()
        }
    }

    private func makeLens() -> NSView {
        if #available(macOS 26.0, *) {
            let glass = NSGlassEffectView()
            glass.style = .regular
            // A smoked tint: the surface's ink is white on every wallpaper.
            glass.tintColor = NSColor(srgbRed: 0.05, green: 0.06, blue: 0.09, alpha: 0.72)
            // The presence is dark ink on a dark membrane; keep the glass in kind.
            glass.appearance = NSAppearance(named: .darkAqua)
            isNative = true
            return glass
        }
        let blur = NSVisualEffectView()
        blur.material = .hudWindow
        blur.blendingMode = .behindWindow
        blur.state = .active
        blur.appearance = NSAppearance(named: .darkAqua)
        return blur
    }

    override func layout() {
        super.layout()
        guard bounds.width > 0, bounds.height > 0 else { return }
        while views.count < panes.count {
            let lens = makeLens()
            // Under the web view, never over it: the page's text and mark stay
            // crisp and the glass only shows through a pane's transparent body.
            addSubview(lens, positioned: .below, relativeTo: subviews.first)
            views.append(lens)
        }
        for (lens, pane) in zip(views, panes) {
            // Page y grows downward from the top of the panel; view y grows upward.
            lens.frame = NSRect(x: pane.rect.minX, y: bounds.height - pane.rect.maxY, width: pane.rect.width, height: pane.rect.height)
            lens.isHidden = false
            if #available(macOS 26.0, *), let glass = lens as? NSGlassEffectView {
                glass.cornerRadius = pane.radius
            } else {
                lens.wantsLayer = true
                lens.layer?.cornerRadius = pane.radius
                lens.layer?.masksToBounds = true
                lens.layer?.cornerCurve = .continuous
            }
        }
    }
}
