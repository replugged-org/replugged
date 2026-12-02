import { intl } from "@common/i18n";
import { ToastType, toast } from "@common/toast";
import { Logger, plugins, themes } from "@replugged";
import { t } from "src/renderer/modules/i18n";
import rpc from "../../apis/rpc";

const logger = Logger.coremod("Watcher");

const uninjectors: Array<() => void> = [];

export function start(): void {
  const uninjectRpc = rpc.registerRPCCommand("REPLUGGED_ADDON_WATCHER", {
    scope: "REPLUGGED_LOCAL",
    handler: async (data) => {
      const { id } = data.args;

      if (typeof id !== "string") throw new Error("Invalid or missing addon ID.");
      let plugin = plugins.plugins.get(id);
      let theme = themes.themes.get(id);
      if (!plugin && !theme) {
        // A newly created addon isn't registered yet, so pull the registries from disk before bailing out
        plugins.loadAll();
        themes.loadMissing();
        plugin = plugins.plugins.get(id);
        theme = themes.themes.get(id);
        if (!plugin && !theme) {
          return {
            success: false,
            error: "ADDON_NOT_FOUND",
          };
        }
      }
      const addon = (plugin ?? theme)!;
      if ([...themes.getDisabled(), ...plugins.getDisabled()].includes(addon.manifest.id)) {
        return {
          success: false,
          error: "ADDON_DISABLED",
        };
      }

      logger.log(`Got request to reload ${addon.manifest.id}.`);

      try {
        if (plugin) {
          await plugins.reload(id);
        } else {
          themes.reload(id);
        }

        toast(
          intl.formatToPlainString(t.REPLUGGED_TOAST_ADDON_RELOAD_SUCCESS, {
            name: addon.manifest.name,
          }),
        );

        return {
          success: true,
        };
      } catch (err) {
        logger.error(`Failed to reload ${addon.manifest.id}`, err);

        toast(
          intl.formatToPlainString(t.REPLUGGED_TOAST_ADDON_RELOAD_FAILED, {
            name: addon.manifest.name,
          }),
          ToastType.FAILURE,
        );

        return {
          success: false,
          error: "RELOAD_FAILED",
        };
      }
    },
  });

  uninjectors.push(uninjectRpc);
}

export function stop(): void {
  uninjectors.forEach((uninject) => uninject());
}
