import { SkillTemplateManager } from "../templates/SkillTemplateManager";
import { ErrorHandler } from "../utils/ErrorHandler";
import { Logger } from "../utils/Logger";

export type CommandHandler = (
  args: string[],
  options?: Record<string, unknown>,
) => Promise<string>;

export interface CommandInfo {
  name: string;
  description: string;
  usage: string;
  aliases?: string[];
  category: CommandCategory;
  examples?: string[];
  options?: CommandOption[];
}

export interface CommandOption {
  name: string;
  description: string;
  type: "string" | "number" | "boolean" | "choice";
  required?: boolean;
  default?: string | number | boolean;
  choices?: string[];
  shortcut?: string;
}

export enum CommandCategory {
  CREATION = "creation",
  MANAGEMENT = "management",
  DEBUGGING = "debugging",
  COLLABORATION = "collaboration",
  CONFIGURATION = "configuration",
  UTILITIES = "utilities",
}

export class CommandRegistry {
  private commands: Map<string, CommandHandler> = new Map();
  private commandInfo: Map<string, CommandInfo> = new Map();
  private aliases: Map<string, string> = new Map();
  private templateManager: SkillTemplateManager;
  private logger: Logger;
  private errorHandler: ErrorHandler;
  private commandHistory: CommandExecution[] = [];
  private maxHistorySize = 100;

  constructor(
    templateManager: SkillTemplateManager,
    logger: Logger,
    errorHandler: ErrorHandler,
  ) {
    this.templateManager = templateManager;
    this.logger = logger;
    this.errorHandler = errorHandler;
  }

  public registerBuiltInCommands(): void {
    // This method will be called to register all built-in commands
    // Individual commands will be registered by the extension
  }

  public registerCommand(
    name: string,
    handler: CommandHandler,
    info: CommandInfo,
  ): void {
    if (this.commands.has(name)) {
      this.logger.warn(`Command '${name}' is being overwritten`);
    }

    this.commands.set(name, handler);
    this.commandInfo.set(name, info);

    // Register aliases
    if (info.aliases) {
      for (const alias of info.aliases) {
        this.aliases.set(alias, name);
        this.logger.debug(`Registered alias: ${alias} -> ${name}`);
      }
    }

    this.logger.debug(`Registered command: ${name}`);
  }

  public unregisterCommand(name: string): void {
    if (this.commands.delete(name)) {
      this.logger.debug(`Unregistered command: ${name}`);
    } else {
      this.logger.warn(`Attempted to unregister non-existent command: ${name}`);
    }
  }

  public async executeCommand(
    name: string,
    args: string[] = [],
    options?: Record<string, unknown>,
  ): Promise<string> {
    const startTime = Date.now();

    // Resolve aliases
    const commandName = this.aliases.get(name) || name;
    const handler = this.commands.get(commandName);

    if (!handler) {
      throw new Error(
        `Unknown command: ${name}${this.aliases.has(name) ? " (did you mean the main command?)" : ""}`,
      );
    }

    try {
      this.logger.debug(
        `Executing command: ${commandName} with args: ${args.join(", ")}`,
      );

      const result = await handler(args, options);

      // Record execution
      this.recordExecution(
        commandName,
        args,
        options,
        Date.now() - startTime,
        true,
      );

      return result;
    } catch (error) {
      this.recordExecution(
        commandName,
        args,
        options,
        Date.now() - startTime,
        false,
        error as Error,
      );
      this.errorHandler.handleError(error, `Command execution failed: ${name}`);
      throw error;
    }
  }

  public listCommands(): string[] {
    return Array.from(this.commands.keys());
  }

  public getCommandInfo(name: string): CommandInfo | undefined {
    return this.commandInfo.get(name);
  }

  public getAllCommandInfo(): CommandInfo[] {
    return Array.from(this.commandInfo.values());
  }

  public getCommandsByCategory(category: CommandCategory): CommandInfo[] {
    return Array.from(this.commandInfo.values()).filter(
      cmd => cmd.category === category,
    );
  }

  public hasCommand(name: string): boolean {
    return this.commands.has(name) || this.aliases.has(name);
  }

  public getCommandHistory(): CommandExecution[] {
    return [...this.commandHistory];
  }

  public clearHistory(): void {
    this.commandHistory = [];
    this.logger.info("Command history cleared");
  }

  private recordExecution(
    command: string,
    args: string[],
    options: Record<string, unknown> | undefined,
    duration: number,
    success: boolean,
    error?: Error,
  ): void {
    const execution: CommandExecution = {
      command,
      args,
      options,
      timestamp: new Date(),
      duration,
      success,
      error: error?.message,
    };

    this.commandHistory.push(execution);

    // Limit history size
    if (this.commandHistory.length > this.maxHistorySize) {
      this.commandHistory.shift();
    }
  }

  public async suggestCommands(partial: string): Promise<CommandInfo[]> {
    const allCommands = this.getAllCommandInfo();
    const lowerPartial = partial.toLowerCase();

    return allCommands
      .filter(
        cmd =>
          cmd.name.toLowerCase().includes(lowerPartial) ||
          cmd.aliases?.some(alias =>
            alias.toLowerCase().includes(lowerPartial),
          ) ||
          cmd.description.toLowerCase().includes(lowerPartial),
      )
      .slice(0, 5);
  }

  public async createPlugin(
    name: string,
    args: string[] = [],
    options?: Record<string, unknown>,
  ): Promise<string> {
    console.log(
      `Creating plugin: ${name} with args: ${args} and options: ${JSON.stringify(options)}`,
    );
    // Implementation for creating a new plugin
    return "Plugin creation functionality would be implemented here";
  }
}
interface CommandExecution {
  command: string;
  args: string[];
  options?: Record<string, unknown>;
  timestamp: Date;
  duration: number;
  success: boolean;
  error?: string;
}
