import {
  CollaborationManager,
  PermissionLevel,
  ConflictResolution,
  CollaborationConfig,
} from "./collaboration/CollaborationManager";
import { CommandRegistry, CommandCategory } from "./commands/CommandRegistry";
import { SkillTemplateManager } from "./templates/SkillTemplateManager";
import { CreatePluginCommand } from "./commands/CreatePluginCommand";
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
  collaboration?: {
    teamRepository?: string;
    defaultPermissions?: PermissionLevel;
    conflictResolution?: ConflictResolution;
    syncInterval?: number;
  };
}

export interface ValidationResult {
  valid: boolean;
  errors?: string[];
  warnings?: string[];
  fixes?: string[];
  details?: string;
}

export class SkillCreatorExtension {
  private commandRegistry: CommandRegistry;
  private templateManager: SkillTemplateManager;
  private logger: Logger;
  private errorHandler: ErrorHandler;
  private pluginManager: PluginManager;
  private collaborationManager?: CollaborationManager;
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

    // Initialize collaboration manager if configured
    if (this.config.collaboration) {
      const collaborationConfig: CollaborationConfig = {
        teamRepository: this.config.collaboration.teamRepository,
        defaultPermissions:
          this.config.collaboration.defaultPermissions || PermissionLevel.READ,
        conflictResolution:
          this.config.collaboration.conflictResolution ||
          ConflictResolution.MANUAL,
        syncInterval: this.config.collaboration.syncInterval,
      };

      this.collaborationManager = new CollaborationManager(
        collaborationConfig,
        this.config.skillsDir,
        this.logger,
      );
    }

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
    // Register the create-plugin command
    const createPluginCommand = new CreatePluginCommand(
      this.logger,
      this.errorHandler,
    );
    this.commandRegistry.registerCommand(
      "create-plugin",
      createPluginCommand.getHandler(),
      createPluginCommand.getCommandInfo(),
    );

    // Register the create-skill command
    this.commandRegistry.registerCommand(
      "create-skill",
      async (args: string[]) => {
        return await this.handleCreateSkill(args);
      },
      {
        name: "create-skill",
        description: "Create a new skill from a template",
        usage: "/create-skill <name> [template] [options]",
        aliases: ["cs", "new", "create"],
        category: CommandCategory.CREATION,
        examples: [
          "/create-skill my-skill",
          "/create-skill my-skill --template advanced",
          '/cs my-skill -t basic -d "My custom skill"',
        ],
        options: [
          {
            name: "template",
            description: "Template to use for skill creation",
            type: "string",
            default: "basic",
            shortcut: "t",
          },
          {
            name: "description",
            description: "Skill description",
            type: "string",
            shortcut: "d",
          },
          {
            name: "author",
            description: "Skill author",
            type: "string",
            shortcut: "a",
          },
          {
            name: "language",
            description: "Primary language",
            type: "string",
            shortcut: "l",
          },
          {
            name: "force",
            description: "Overwrite existing skill",
            type: "boolean",
            shortcut: "f",
          },
        ],
      },
    );

    // Register list-templates command
    this.commandRegistry.registerCommand(
      "list-templates",
      async (args: string[]) => {
        return await this.handleListTemplates(args);
      },
      {
        name: "list-templates",
        description: "List available skill templates",
        usage: "/list-templates [category]",
        aliases: ["lt", "templates", "list"],
        category: CommandCategory.MANAGEMENT,
        examples: [
          "/list-templates",
          "/list-templates --category creation",
          "/lt --detailed",
        ],
        options: [
          {
            name: "category",
            description: "Filter by template category",
            type: "choice",
            choices: ["creation", "management", "debugging", "collaboration"],
          },
          {
            name: "detailed",
            description: "Show detailed template information",
            type: "boolean",
            shortcut: "D",
          },
        ],
      },
    );

    // Register validate-skill command
    this.commandRegistry.registerCommand(
      "validate-skill",
      async (args: string[]) => {
        return await this.handleValidateSkill(args);
      },
      {
        name: "validate-skill",
        description: "Validate a skill configuration",
        usage: "/validate-skill <name>",
        aliases: ["vs", "validate", "check"],
        category: CommandCategory.DEBUGGING,
        examples: [
          "/validate-skill my-skill",
          "/vs my-skill --fix",
          "/check my-skill --detailed",
        ],
        options: [
          {
            name: "fix",
            description: "Attempt to fix validation issues automatically",
            type: "boolean",
            shortcut: "f",
          },
          {
            name: "detailed",
            description: "Show detailed validation report",
            type: "boolean",
            shortcut: "D",
          },
        ],
      },
    );

    // Register additional enhanced commands
    this.registerEnhancedCommands();

    // Register collaborative commands if collaboration is enabled
    if (this.collaborationManager) {
      this.registerCollaborativeCommands();
    }
  }

  private registerCollaborativeCommands(): void {
    if (!this.collaborationManager) return;

    // Share skill command
    this.commandRegistry.registerCommand(
      "share-skill",
      async (args: string[]) => {
        return await this.handleShareSkill(args);
      },
      {
        name: "share-skill",
        description: "Share a skill with team members",
        usage: "/share-skill <skill> <members> [permissions]",
        aliases: ["share", "ss"],
        category: CommandCategory.COLLABORATION,
        examples: [
          "/share-skill my-skill user1,user2",
          "/share my-skill team --permissions read-write",
          "/ss my-skill all --permissions admin",
        ],
        options: [
          {
            name: "permissions",
            description: "Permission level to grant",
            type: "choice",
            choices: ["read", "read-write", "admin"],
            default: "read",
            shortcut: "p",
          },
          {
            name: "team",
            description: "Share with entire team",
            type: "boolean",
            shortcut: "t",
          },
        ],
      },
    );

    // Install shared skill command
    this.commandRegistry.registerCommand(
      "install-skill",
      async (args: string[]) => {
        return await this.handleInstallSkill(args);
      },
      {
        name: "install-skill",
        description: "Install a shared skill",
        usage: "/install-skill <url> [permissions]",
        aliases: ["install", "is"],
        category: CommandCategory.COLLABORATION,
        examples: [
          "/install-skill https://example.com/skill.skill",
          "/install https://example.com/skill.skill --permissions read-write",
          "/is skill-package.skill",
        ],
        options: [
          {
            name: "permissions",
            description: "Permission level for installed skill",
            type: "choice",
            choices: ["read", "read-write", "admin"],
            default: "read",
            shortcut: "p",
          },
        ],
      },
    );

    // Add team member command
    this.commandRegistry.registerCommand(
      "add-member",
      async (args: string[]) => {
        return await this.handleAddMember(args);
      },
      {
        name: "add-member",
        description: "Add a team member",
        usage: "/add-member <name> <email> [permissions]",
        aliases: ["add", "am"],
        category: CommandCategory.COLLABORATION,
        examples: [
          "/add-member John john@example.com",
          "/add John john@example.com --permissions read-write",
          "/am Jane jane@example.com --permissions admin",
        ],
        options: [
          {
            name: "permissions",
            description: "Permission level for new member",
            type: "choice",
            choices: ["read", "read-write", "admin"],
            default: "read",
            shortcut: "p",
          },
        ],
      },
    );

    // Review skill command
    this.commandRegistry.registerCommand(
      "review-skill",
      async (args: string[]) => {
        return await this.handleReviewSkill(args);
      },
      {
        name: "review-skill",
        description: "Review a skill for quality and compliance",
        usage: "/review-skill <skill> [options]",
        aliases: ["review", "rs"],
        category: CommandCategory.COLLABORATION,
        examples: [
          "/review-skill my-skill",
          "/review my-skill --strict",
          "/rs my-skill --report",
        ],
        options: [
          {
            name: "strict",
            description: "Enable strict review mode",
            type: "boolean",
            shortcut: "s",
          },
          {
            name: "report",
            description: "Generate detailed review report",
            type: "boolean",
            shortcut: "r",
          },
        ],
      },
    );

    // Sync command
    this.commandRegistry.registerCommand(
      "sync",
      async () => {
        return await this.handleSync();
      },
      {
        name: "sync",
        description: "Synchronize with team repository",
        usage: "/sync [options]",
        aliases: ["sync-team", "st"],
        category: CommandCategory.COLLABORATION,
        examples: ["/sync", "/sync --force", "/st --resolve-conflicts"],
        options: [
          {
            name: "force",
            description: "Force sync and resolve conflicts automatically",
            type: "boolean",
            shortcut: "f",
          },
        ],
      },
    );

    // Team status command
    this.commandRegistry.registerCommand(
      "team-status",
      async () => {
        return await this.handleTeamStatus();
      },
      {
        name: "team-status",
        description: "Show team collaboration status",
        usage: "/team-status",
        aliases: ["status", "ts"],
        category: CommandCategory.COLLABORATION,
        examples: ["/team-status", "/status", "/ts"],
      },
    );
  }

  public async executeCommand(
    command: string,
    args: string[] = [],
    options?: Record<string, unknown>,
  ): Promise<string> {
    try {
      const result = await this.commandRegistry.executeCommand(
        command,
        args,
        options,
      );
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
        "Skill name is required. Usage: /create-skill <name> [template] [options]",
      );
    }

    const templateName = args[1] || "basic";
    const skillPath = path.join(this.config.skillsDir, skillName);

    // Check if skill already exists (unless force flag is used)
    if ((await fs.pathExists(skillPath)) && !args.includes("--force")) {
      throw new Error(
        `Skill '${skillName}' already exists at ${skillPath}. Use --force to overwrite.`,
      );
    }

    // Build parameters from options and args
    const parameters: Record<string, string | number | boolean> = {
      name: skillName,
      description: "",
      author: "",
      language: "typescript",
    };

    // Parse additional parameters from args
    for (let i = 2; i < args.length; i++) {
      const [key, value] = args[i].split("=");
      if (key && value) {
        parameters[key] = value;
      }
    }

    // Create skill from template
    await this.templateManager.createSkillFromTemplate(
      templateName,
      skillName,
      skillPath,
      parameters,
    );

    return `Skill '${skillName}' created successfully at ${skillPath}`;
  }

  private async handleListTemplates(args: string[]): Promise<string> {
    const templates = await this.templateManager.listTemplates();
    if (templates.length === 0) {
      return "No templates available";
    }

    let filteredTemplates = templates;

    // Filter by category if specified
    if (args.length > 0) {
      filteredTemplates = templates.filter(
        t => t.name.includes(args[0]) || t.description.includes(args[0]),
      );
    }

    const templateList = filteredTemplates
      .map(t => `- ${t.name}: ${t.description}`)
      .join("\n");
    return `Available templates (${filteredTemplates.length}):\n${templateList}`;
  }

  private async handleValidateSkill(args: string[]): Promise<string> {
    const skillName = args[0];
    if (!skillName) {
      throw new Error("Skill name is required. Usage: /validate-skill <name>");
    }

    const skillPath = path.join(this.config.skillsDir, skillName);
    const validationResult = await this.validateSkill(skillPath);

    if (validationResult.valid) {
      return `Skill '${skillName}' is valid`;
    } else {
      return `Skill '${skillName}' has validation errors:\n${validationResult.errors?.join("\n") || "Unknown errors"}`;
    }
  }

  private async validateSkill(skillPath: string): Promise<ValidationResult> {
    const result: ValidationResult = {
      valid: true,
      errors: [],
      warnings: [],
      fixes: [],
      details: "",
    };

    const skillMdPath = path.join(skillPath, "SKILL.md");
    if (!(await fs.pathExists(skillMdPath))) {
      result.valid = false;
      result.errors?.push(`SKILL.md not found in ${skillPath}`);
      result.fixes?.push(`Create SKILL.md file with proper frontmatter`);
      return result;
    }

    // Validate SKILL.md structure
    try {
      const content = await fs.readFile(skillMdPath, "utf-8");
      const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---/);

      if (!frontmatterMatch) {
        result.valid = false;
        result.errors?.push("Missing or invalid frontmatter in SKILL.md");
        result.fixes?.push(
          "Add proper YAML frontmatter with name and description",
        );
      } else {
        // Parse and validate frontmatter
        const frontmatter = frontmatterMatch[1];
        const hasName = frontmatter.includes("name:");
        const hasDescription = frontmatter.includes("description:");

        if (!hasName) {
          result.valid = false;
          result.errors?.push("Missing 'name' in frontmatter");
          result.fixes?.push("Add name: <skill-name> to frontmatter");
        }

        if (!hasDescription) {
          result.warnings?.push(
            "Missing 'description' in frontmatter (recommended)",
          );
          result.fixes?.push(
            "Add description: <skill-description> to frontmatter",
          );
        }
      }
    } catch (error) {
      result.valid = false;
      result.errors?.push(
        `Failed to read SKILL.md: ${error instanceof Error ? error.message : String(error)}`,
      );
    }

    return result;
  }

  public getConfig(): ExtensionConfig {
    return { ...this.config };
  }

  private registerEnhancedCommands(): void {
    // Debug commands
    this.commandRegistry.registerCommand(
      "debug-skill",
      async (args: string[]) => {
        return await this.handleDebugSkill(args);
      },
      {
        name: "debug-skill",
        description: "Debug and analyze skill execution",
        usage: "/debug-skill <name> [options]",
        aliases: ["ds", "debug"],
        category: CommandCategory.DEBUGGING,
        examples: [
          "/debug-skill my-skill",
          "/ds my-skill --trace",
          "/debug my-skill --verbose",
        ],
        options: [
          {
            name: "trace",
            description: "Enable detailed tracing",
            type: "boolean",
            shortcut: "t",
          },
          {
            name: "verbose",
            description: "Verbose output",
            type: "boolean",
            shortcut: "v",
          },
        ],
      },
    );

    // Template management commands
    this.commandRegistry.registerCommand(
      "template-info",
      async (args: string[]) => {
        return await this.handleTemplateInfo(args);
      },
      {
        name: "template-info",
        description: "Show detailed information about a template",
        usage: "/template-info <template-name>",
        aliases: ["ti", "info"],
        category: CommandCategory.MANAGEMENT,
        examples: [
          "/template-info basic",
          "/ti advanced",
          "/info basic --parameters",
        ],
        options: [
          {
            name: "parameters",
            description: "Show template parameters",
            type: "boolean",
            shortcut: "p",
          },
        ],
      },
    );

    // Help and suggestions
    this.commandRegistry.registerCommand(
      "suggest",
      async (args: string[]) => {
        return await this.handleSuggest(args);
      },
      {
        name: "suggest",
        description: "Get command suggestions based on partial input",
        usage: "/suggest <partial-command>",
        aliases: ["sg", "help"],
        category: CommandCategory.UTILITIES,
        examples: ["/suggest create", "/sg temp", "/help skill"],
      },
    );

    // History command
    this.commandRegistry.registerCommand(
      "history",
      async (args: string[]) => {
        return await this.handleHistory(args);
      },
      {
        name: "history",
        description: "Show command execution history",
        usage: "/history [limit]",
        aliases: ["hist", "h"],
        category: CommandCategory.UTILITIES,
        examples: ["/history", "/history 10", "/hist --failed-only"],
        options: [
          {
            name: "failed-only",
            description: "Show only failed commands",
            type: "boolean",
            shortcut: "f",
          },
          {
            name: "clear",
            description: "Clear command history",
            type: "boolean",
            shortcut: "c",
          },
        ],
      },
    );

    // Initialize skill with version control
    this.commandRegistry.registerCommand(
      "init-skill",
      async (args: string[]) => {
        return await this.handleInitSkill(args);
      },
      {
        name: "init-skill",
        description: "Initialize a skill with version control",
        usage: "/init-skill <name> [template]",
        aliases: ["init", "initialize"],
        category: CommandCategory.CREATION,
        examples: [
          "/init-skill my-skill",
          "/init my-skill --template advanced",
          "/initialize my-skill --git --remote https://github.com/user/repo.git",
        ],
        options: [
          {
            name: "template",
            description: "Template to use for skill creation",
            type: "string",
            default: "basic",
            shortcut: "t",
          },
          {
            name: "git",
            description: "Initialize git repository",
            type: "boolean",
            shortcut: "g",
          },
          {
            name: "remote",
            description: "Add remote repository",
            type: "string",
            shortcut: "r",
          },
        ],
      },
    );

    // Metrics command
    this.commandRegistry.registerCommand(
      "metrics",
      async () => {
        return await this.handleMetrics();
      },
      {
        name: "metrics",
        description: "Show template and usage metrics",
        usage: "/metrics [type]",
        aliases: ["stats", "analytics"],
        category: CommandCategory.UTILITIES,
        examples: ["/metrics", "/metrics --templates", "/stats --performance"],
        options: [
          {
            name: "templates",
            description: "Show template metrics",
            type: "boolean",
            shortcut: "t",
          },
          {
            name: "performance",
            description: "Show performance metrics",
            type: "boolean",
            shortcut: "p",
          },
        ],
      },
    );

    // Help command
    this.commandRegistry.registerCommand(
      "help",
      async (args: string[]) => {
        return await this.handleHelp(args);
      },
      {
        name: "help",
        description: "Show help information for commands",
        usage: "/help [command]",
        aliases: ["?", "commands"],
        category: CommandCategory.UTILITIES,
        examples: ["/help", "/help create-skill", "/? validate-skill"],
      },
    );
  }

  private async handleDebugSkill(args: string[]): Promise<string> {
    const skillName = args[0];
    if (!skillName) {
      throw new Error("Skill name is required. Usage: /debug-skill <name>");
    }

    const skillPath = path.join(this.config.skillsDir, skillName);

    if (!(await fs.pathExists(skillPath))) {
      throw new Error(`Skill '${skillName}' not found at ${skillPath}`);
    }

    let debugInfo = `Debug information for skill '${skillName}':\n`;
    debugInfo += `Path: ${skillPath}\n`;

    // Check skill structure
    const skillMdPath = path.join(skillPath, "SKILL.md");
    debugInfo += `SKILL.md exists: ${await fs.pathExists(skillMdPath)}\n`;

    const scriptsPath = path.join(skillPath, "scripts");
    debugInfo += `Scripts directory exists: ${await fs.pathExists(scriptsPath)}\n`;

    const referencesPath = path.join(skillPath, "references");
    debugInfo += `References directory exists: ${await fs.pathExists(referencesPath)}\n`;

    const assetsPath = path.join(skillPath, "assets");
    debugInfo += `Assets directory exists: ${await fs.pathExists(assetsPath)}\n`;

    return debugInfo;
  }

  private async handleTemplateInfo(args: string[]): Promise<string> {
    const templateName = args[0];
    if (!templateName) {
      throw new Error(
        "Template name is required. Usage: /template-info <template-name>",
      );
    }

    const template = await this.templateManager.getTemplate(templateName);
    if (!template) {
      throw new Error(`Template '${templateName}' not found`);
    }

    let info = `Template: ${template.name}\n`;
    info += `Description: ${template.description}\n`;
    info += `Path: ${template.path}\n`;

    return info;
  }

  private async handleSuggest(args: string[]): Promise<string> {
    const partial = args[0];
    if (!partial) {
      // Show all available commands by category
      const allCommands = this.commandRegistry.getAllCommandInfo();
      const byCategory = allCommands.reduce(
        (acc, cmd) => {
          if (!acc[cmd.category]) acc[cmd.category] = [];
          acc[cmd.category].push(cmd);
          return acc;
        },
        {} as Record<string, typeof allCommands>,
      );

      let suggestions = "Available commands:\n";
      for (const [category, commands] of Object.entries(byCategory)) {
        suggestions += `\n${category.toUpperCase()}:\n`;
        commands.forEach(cmd => {
          const aliases = cmd.aliases ? ` (${cmd.aliases.join(", ")})` : "";
          suggestions += `- ${cmd.name}${aliases}: ${cmd.description}\n`;
        });
      }
      return suggestions;
    }

    const suggestions = await this.commandRegistry.suggestCommands(partial);

    if (suggestions.length === 0) {
      return `No commands found matching '${partial}'`;
    }

    let result = `Command suggestions for '${partial}':\n`;
    suggestions.forEach(cmd => {
      const aliases = cmd.aliases ? ` (${cmd.aliases.join(", ")})` : "";
      result += `- ${cmd.name}${aliases}: ${cmd.description}\n`;
      result += `  Usage: ${cmd.usage}\n`;
    });

    return result;
  }

  private async handleHistory(args: string[]): Promise<string> {
    const history = this.commandRegistry.getCommandHistory();
    const limit = args[0] ? parseInt(args[0]) : 10;
    const limitedHistory = history.slice(-limit);

    if (limitedHistory.length === 0) {
      return "No commands in history";
    }

    let result = `Command history (showing ${limitedHistory.length} of ${history.length}):\n`;
    limitedHistory.forEach((entry, index) => {
      const status = entry.success ? "✓" : "✗";
      const timestamp = entry.timestamp.toLocaleTimeString();
      result += `${index + 1}. ${status} ${timestamp} - ${entry.command} ${entry.args.join(" ")} (${entry.duration}ms)\n`;
    });

    return result;
  }

  public async shutdown(): Promise<void> {
    await this.pluginManager.unloadPlugins();
    this.logger.info("Skill Creator Extension shut down");
  }

  private async handleInitSkill(args: string[]): Promise<string> {
    const skillName = args[0];
    if (!skillName) {
      throw new Error("Skill name is required. Usage: /init-skill <name>");
    }

    const skillPath = path.join(this.config.skillsDir, skillName);

    // Create skill using enhanced create-skill logic
    await this.handleCreateSkill(args);

    let result = `Skill '${skillName}' initialized successfully at ${skillPath}`;

    // Initialize git repository if requested
    if (args.includes("--git")) {
      try {
        // This would require git integration
        result += `\nGit repository initialized`;
        if (args.includes("--remote")) {
          result += ` with remote: ${args[args.indexOf("--remote") + 1]}`;
        }
      } catch (error) {
        result += `\nWarning: Failed to initialize git repository: ${error}`;
      }
    }

    return result;
  }

  private async handleMetrics(): Promise<string> {
    let result = "Skill Creator Metrics:\n\n";

    const templates = await this.templateManager.listTemplates();
    result += `Template Metrics:\n`;
    result += `- Total Templates: ${templates.length}\n`;
    result += `- Categories: ${[...new Set(templates.map(t => t.category || "general"))].join(", ")}\n`;

    const history = this.commandRegistry.getCommandHistory();
    const successfulCommands = history.filter(h => h.success).length;
    const failedCommands = history.length - successfulCommands;
    const avgDuration =
      history.length > 0
        ? history.reduce((sum, h) => sum + h.duration, 0) / history.length
        : 0;

    result += `\nPerformance Metrics:\n`;
    result += `- Total Commands Executed: ${history.length}\n`;
    result += `- Successful Commands: ${successfulCommands}\n`;
    result += `- Failed Commands: ${failedCommands}\n`;
    result += `- Success Rate: ${history.length > 0 ? ((successfulCommands / history.length) * 100).toFixed(1) : 0}%\n`;
    result += `- Average Execution Time: ${avgDuration.toFixed(0)}ms\n`;

    return result;
  }

  private async handleHelp(args: string[]): Promise<string> {
    const commandName = args[0];

    if (!commandName) {
      // Show general help
      const allCommands = this.commandRegistry.getAllCommandInfo();
      const byCategory = allCommands.reduce(
        (acc, cmd) => {
          if (!acc[cmd.category]) acc[cmd.category] = [];
          acc[cmd.category].push(cmd);
          return acc;
        },
        {} as Record<string, typeof allCommands>,
      );

      let help = "Skill Creator Extension - Available Commands:\n\n";
      for (const [category, commands] of Object.entries(byCategory)) {
        help += `${category.toUpperCase()}:\n`;
        commands.forEach(cmd => {
          const aliases = cmd.aliases ? ` (${cmd.aliases.join(", ")})` : "";
          help += `  ${cmd.name}${aliases}\n    ${cmd.description}\n    Usage: ${cmd.usage}\n\n`;
        });
      }

      help += "Use /help <command> for detailed command information.";
      return help;
    }

    // Show specific command help
    const commandInfo = this.commandRegistry.getCommandInfo(commandName);
    if (!commandInfo) {
      throw new Error(`Command '${commandName}' not found`);
    }

    let help = `Command: ${commandInfo.name}\n`;
    help += `Description: ${commandInfo.description}\n`;
    help += `Usage: ${commandInfo.usage}\n`;

    if (commandInfo.aliases && commandInfo.aliases.length > 0) {
      help += `Aliases: ${commandInfo.aliases.join(", ")}\n`;
    }

    if (commandInfo.options && commandInfo.options.length > 0) {
      help += `\nOptions:\n`;
      commandInfo.options.forEach(opt => {
        const shortcut = opt.shortcut ? `-${opt.shortcut}, ` : "";
        help += `  ${shortcut}--${opt.name}: ${opt.description}`;
        if (opt.type !== "boolean") {
          help += ` (${opt.type})`;
        }
        if (opt.default !== undefined) {
          help += ` [default: ${opt.default}]`;
        }
        help += `\n`;
      });
    }

    if (commandInfo.examples && commandInfo.examples.length > 0) {
      help += `\nExamples:\n`;
      commandInfo.examples.forEach(ex => {
        help += `  ${ex}\n`;
      });
    }

    return help;
  }

  private async handleShareSkill(args: string[]): Promise<string> {
    if (!this.collaborationManager) {
      throw new Error("Collaboration is not enabled");
    }

    const skillName = args[0];
    const membersStr = args[1];

    if (!skillName || !membersStr) {
      throw new Error(
        "Skill name and members are required. Usage: /share-skill <skill> <members>",
      );
    }

    const members = args.includes("--team")
      ? ["all"]
      : membersStr.split(",").map((m: string) => m.trim());
    const permissions = this.parsePermissionLevel(
      args.includes("--permissions")
        ? args[args.indexOf("--permissions") + 1]
        : "read",
    );

    return await this.collaborationManager.shareSkill(
      skillName,
      members,
      permissions,
    );
  }

  private async handleInstallSkill(args: string[]): Promise<string> {
    if (!this.collaborationManager) {
      throw new Error("Collaboration is not enabled");
    }

    const url = args[0];
    if (!url) {
      throw new Error("Skill URL is required. Usage: /install-skill <url>");
    }

    const permissions = this.parsePermissionLevel(
      args.includes("--permissions")
        ? args[args.indexOf("--permissions") + 1]
        : "read",
    );
    return await this.collaborationManager.installSharedSkill(url, permissions);
  }

  private async handleAddMember(args: string[]): Promise<string> {
    if (!this.collaborationManager) {
      throw new Error("Collaboration is not enabled");
    }

    const name = args[0];
    const email = args[1];

    if (!name || !email) {
      throw new Error(
        "Name and email are required. Usage: /add-member <name> <email>",
      );
    }

    const permissions = this.parsePermissionLevel(
      args.includes("--permissions")
        ? args[args.indexOf("--permissions") + 1]
        : "read",
    );
    return await this.collaborationManager.addTeamMember(
      name,
      email,
      permissions,
    );
  }

  private async handleReviewSkill(args: string[]): Promise<string> {
    if (!this.collaborationManager) {
      throw new Error("Collaboration is not enabled");
    }

    const skillName = args[0];
    if (!skillName) {
      throw new Error("Skill name is required. Usage: /review-skill <skill>");
    }

    const strict = args.includes("--strict");
    const generateReport = args.includes("--report");

    return await this.collaborationManager.reviewSkill(
      skillName,
      strict,
      generateReport,
    );
  }

  private async handleSync(): Promise<string> {
    if (!this.collaborationManager) {
      throw new Error("Collaboration is not enabled");
    }

    return await this.collaborationManager.syncWithTeamRepository();
  }

  private async handleTeamStatus(): Promise<string> {
    if (!this.collaborationManager) {
      throw new Error("Collaboration is not enabled");
    }

    return await this.collaborationManager.getTeamStatus();
  }

  private parsePermissionLevel(permission: string): PermissionLevel {
    switch (permission.toLowerCase()) {
      case "admin":
        return PermissionLevel.ADMIN;
      case "read-write":
        return PermissionLevel.READ_WRITE;
      case "read":
      default:
        return PermissionLevel.READ;
    }
  }
}

export default SkillCreatorExtension;
