import { SkillTemplateManager } from "./templates/SkillTemplateManager";
import { CommandRegistry } from "./commands/CommandRegistry";
import { PluginManager } from "./plugins/PluginManager";
import { ErrorHandler } from "./utils/ErrorHandler";
import { Logger } from "./utils/Logger";
import * as fs from "fs-extra";
import * as path from "path";

export interface ExtensionConfig {
  templatesDir: string;
  skillsDir: string;
  pluginsDir: string;
  cacheDir: string;
}

export class SkillCreatorExtension {
  private commandRegistry: CommandRegistry;
  private templateManager: SkillTemplateManager;
  private logger: Logger;
  private errorHandler: ErrorHandler;
  private pluginManager: PluginManager;
  private config: ExtensionConfig;

  constructor(config: Partial<ExtensionConfig> = {}) {
    this.config = {
      templatesDir:
        config.templatesDir || path.join(__dirname, "..", "templates"),
      skillsDir: config.skillsDir || ".gemini/skills",
      pluginsDir: config.pluginsDir || path.join(__dirname, "..", "plugins"),
      cacheDir: config.cacheDir || path.join(__dirname, "..", ".cache"),
      ...config,
    };

    this.logger = new Logger();
    this.errorHandler = new ErrorHandler(this.logger);
    this.templateManager = new SkillTemplateManager(
      this.config.templatesDir,
      this.config.cacheDir,
      this.logger,
    );
    this.pluginManager = new PluginManager(this.config.pluginsDir, this.logger);
    this.commandRegistry = new CommandRegistry(
      this.templateManager,
      this.logger,
      this.errorHandler,
    );

    // Register built-in commands synchronously
    this.registerBuiltInCommands();

    this.initialize();
  }

  private async initialize(): Promise<void> {
    try {
      // Ensure necessary directories exist
      await fs.ensureDir(this.config.templatesDir);
      await fs.ensureDir(this.config.skillsDir);
      await fs.ensureDir(this.config.pluginsDir);
      await fs.ensureDir(this.config.cacheDir);

      // Load plugins
      await this.pluginManager.loadPlugins();

      this.logger.info("Skill Creator Extension initialized successfully");
    } catch (error) {
      this.errorHandler.handleError(error, "Failed to initialize extension");
    }
  }

  private registerBuiltInCommands(): void {
    // Register the create-skill command
    this.commandRegistry.registerCommand(
      "create-skill",
      async (args: string[]) => {
        return await this.handleCreateSkill(args);
      },
    );

    // Register other built-in commands as needed
    this.commandRegistry.registerCommand("list-templates", async () => {
      return await this.handleListTemplates();
    });

    this.commandRegistry.registerCommand(
      "validate-skill",
      async (args: string[]) => {
        return await this.handleValidateSkill(args);
      },
    );
  }

  public async executeCommand(
    command: string,
    args: string[] = [],
  ): Promise<string> {
    try {
      const result = await this.commandRegistry.executeCommand(command, args);
      this.logger.info(`Command '${command}' executed successfully`);
      return result;
    } catch (error) {
      return this.errorHandler.handleError(
        error,
        `Failed to execute command '${command}'`,
      );
    }
  }

  private async handleCreateSkill(args: string[]): Promise<string> {
    const skillName = args[0];
    if (!skillName) {
      throw new Error(
        "Skill name is required. Usage: /create-skill <name> [template] [param1=value1] [param2=value2] ...",
      );
    }

    const templateName = args[1] || "basic";
    const skillPath = path.join(this.config.skillsDir, skillName);

    // Check if skill already exists
    if (await fs.pathExists(skillPath)) {
      throw new Error(`Skill '${skillName}' already exists at ${skillPath}`);
    }

    // Parse additional parameters from args[2..]
    const parameters: Record<string, string> = {};
    for (let i = 2; i < args.length; i++) {
      const [key, value] = args[i].split("=");
      if (key && value) {
        parameters[key] = value;
      }
    }

    // Set default name parameter
    parameters.name = skillName;

    // Create skill from template
    await this.templateManager.createSkillFromTemplate(
      templateName,
      skillName,
      skillPath,
      parameters,
    );

    return `Skill '${skillName}' created successfully at ${skillPath}`;
  }

  private async handleListTemplates(): Promise<string> {
    const templates = await this.templateManager.listTemplates();
    if (templates.length === 0) {
      return "No templates available";
    }

    const templateList = templates
      .map(t => `- ${t.name}: ${t.description}`)
      .join("\n");
    return `Available templates:\n${templateList}`;
  }

  private async handleValidateSkill(args: string[]): Promise<string> {
    const skillName = args[0];
    if (!skillName) {
      throw new Error("Skill name is required. Usage: /validate-skill <name>");
    }

    const skillPath = path.join(this.config.skillsDir, skillName);
    const isValid = await this.validateSkill(skillPath);

    return isValid
      ? `Skill '${skillName}' is valid`
      : `Skill '${skillName}' has validation errors`;
  }

  private async validateSkill(skillPath: string): Promise<boolean> {
    const skillMdPath = path.join(skillPath, "SKILL.md");
    if (!(await fs.pathExists(skillMdPath))) {
      this.logger.error(`SKILL.md not found in ${skillPath}`);
      return false;
    }

    // Additional validation logic can be added here
    return true;
  }

  public getConfig(): ExtensionConfig {
    return { ...this.config };
  }

  public async shutdown(): Promise<void> {
    await this.pluginManager.unloadPlugins();
    this.logger.info("Skill Creator Extension shut down");
  }
}

export default SkillCreatorExtension;
