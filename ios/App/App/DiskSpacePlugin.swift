import Capacitor
import UIKit

/// Reports free disk space so the app can warn before storage runs out.
/// (Capacitor's Device plugin no longer exposes this.) Declared in
/// PrivacyInfo.xcprivacy with reason E174.1.
@objc(DiskSpacePlugin)
public class DiskSpacePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DiskSpacePlugin"
    public let jsName = "DiskSpace"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getFreeSpace", returnType: CAPPluginReturnPromise)
    ]

    @objc func getFreeSpace(_ call: CAPPluginCall) {
        let url = URL(fileURLWithPath: NSHomeDirectory())
        do {
            let values = try url.resourceValues(forKeys: [
                .volumeAvailableCapacityForImportantUsageKey,
                .volumeTotalCapacityKey,
            ])
            call.resolve([
                "free": Double(values.volumeAvailableCapacityForImportantUsage ?? 0),
                "total": Double(values.volumeTotalCapacity ?? 0),
            ])
        } catch {
            call.reject("Could not read disk space", nil, error)
        }
    }
}

/// Registers the app's own native plugins with the Capacitor bridge.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(DiskSpacePlugin())
    }
}
