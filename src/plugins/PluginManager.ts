import { Logger } from "../utils/Logger";
import * as fs from "fs-extra";
import * as path from "path";

export interface Plugin {
  name: string;
  version: string;
  description: string;
  activate(context: PluginContext): Promise<void>;
  deactivate(): Promise<void>;
}

export interface PluginContext {
  registerCommand(
    name: string,
    handler: (args: string[]) => Promise<string>,
  ): void;
  unregisterCommand(name: string): void;
  getTemplateManager(): unknown; // We'll type this properly later
  getLogger(): Logger;
}

export class PluginManager {
  private pluginsDir: string;
  private logger: Logger;
  private loadedPlugins: Map<string, Plugin> = new Map();
  private pluginContexts: Map<string, PluginContext> = new Map();

  constructor(pluginsDir: string, logger: Logger) {
    this.pluginsDir = pluginsDir;
    this.logger = logger;
  }

  public async loadPlugins(): Promise<void> {
    try {
      const pluginDirs = await fs.readdir(this.pluginsDir);

      for (const dir of pluginDirs) {
        const pluginPath = path.join(this.pluginsDir, dir);
        const stat = await fs.stat(pluginPath);

        if (stat.isDirectory()) {
          await this.loadPlugin(dir, pluginPath);
        }
      }

      this.logger.info(`Loaded ${this.loadedPlugins.size} plugins`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to load plugins: ${errorMessage}`);
    }
  }

  private async loadPlugin(name: string, pluginPath: string): Promise<void> {
    try {
      const packageJsonPath = path.join(pluginPath, "package.json");
      const packageExists = await fs.pathExists(packageJsonPath);

      if (!packageExists) {
        this.logger.warn(`Plugin ${name} missing package.json, skipping`);
        return;
      }

      const packageJson = await fs.readJson(packageJsonPath);
      const mainFile = packageJson.main || "index.js";

      // For now, we'll assume plugins are compiled JavaScript
      // In a real implementation, you might want to handle TypeScript compilation
      const pluginModulePath = path.join(pluginPath, mainFile);
      const pluginExists = await fs.pathExists(pluginModulePath);

      if (!pluginExists) {
        this.logger.warn(`Plugin ${name} main file not found: ${mainFile}`);
        return;
      }

      // Dynamic import of the plugin
      const pluginModule = await import(pluginModulePath);
      const PluginClass = pluginModule.default || pluginModule.Plugin;

      if (!PluginClass) {
        this.logger.warn(`Plugin ${name} does not export a valid plugin class`);
        return;
      }

      const plugin: Plugin = new PluginClass();
      const context = this.createPluginContext(name);

      await plugin.activate(context);

      this.loadedPlugins.set(name, plugin);
      this.pluginContexts.set(name, context);

      this.logger.info(`Plugin ${name} loaded successfully`);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to load plugin ${name}: ${errorMessage}`);
    }
  }

  private createPluginContext(pluginName: string): PluginContext {
    return {
      registerCommand: (
        name: string,
        handler: (args: string[]) => Promise<string>,
      ) => {
        // This would need to be injected from the main extension
        this.logger.debug(`Plugin ${pluginName} registering command: ${name}`);
        // TODO: Implementation would delegate to CommandRegistry
        // For now, handler is stored but not used
        void handler;
      },
      unregisterCommand: (name: string) => {
        this.logger.debug(
          `Plugin ${pluginName} unregistering command: ${name}`,
        );
        // Implementation would delegate to CommandRegistry
      },
      getTemplateManager: () => {
        // Return template manager instance
        return null; // Placeholder
      },
      getLogger: () => {
        return this.logger;
      },
    };
  }

  public async unloadPlugins(): Promise<void> {
    for (const [name, plugin] of this.loadedPlugins) {
      try {
        await plugin.deactivate();
        this.logger.info(`Plugin ${name} unloaded successfully`);
      } catch (error) {
        const errorMessage =
          error instanceof Error ? error.message : String(error);
        this.logger.error(`Failed to unload plugin ${name}: ${errorMessage}`);
      }
    }

    this.loadedPlugins.clear();
    this.pluginContexts.clear();
  }

  public getLoadedPlugins(): string[] {
    return Array.from(this.loadedPlugins.keys());
  }

  public getPlugin(name: string): Plugin | undefined {
    return this.loadedPlugins.get(name);
  }

  public async reloadPlugin(name: string): Promise<boolean> {
    if (!this.loadedPlugins.has(name)) {
      return false;
    }

    const plugin = this.loadedPlugins.get(name)!;
    await plugin.deactivate();

    const pluginPath = path.join(this.pluginsDir, name);
    this.loadedPlugins.delete(name);
    this.pluginContexts.delete(name);

    await this.loadPlugin(name, pluginPath);
    return this.loadedPlugins.has(name);
  }

  public async installPlugin(pluginPath: string): Promise<boolean> {
    try {
      const pluginName = path.basename(pluginPath);
      const targetPath = path.join(this.pluginsDir, pluginName);

      await fs.copy(pluginPath, targetPath);
      await this.loadPlugin(pluginName, targetPath);

      return this.loadedPlugins.has(pluginName);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to install plugin from ${pluginPath}: ${errorMessage}`,
      );
      return false;
    }
  }

  public async uninstallPlugin(name: string): Promise<boolean> {
    if (!this.loadedPlugins.has(name)) {
      return false;
    }

    const plugin = this.loadedPlugins.get(name)!;
    await plugin.deactivate();

    const pluginPath = path.join(this.pluginsDir, name);

    try {
      await fs.remove(pluginPath);
      this.loadedPlugins.delete(name);
      this.pluginContexts.delete(name);
      this.logger.info(`Plugin ${name} uninstalled successfully`);
      return true;
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      this.logger.error(`Failed to uninstall plugin ${name}: ${errorMessage}`);
      return false;
    }
  }
}
