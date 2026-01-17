import { SkillTemplateManager } from "../templates/SkillTemplateManager";
import { ErrorHandler } from "../utils/ErrorHandler";
import { Logger } from "../utils/Logger";

export type CommandHandler = (args: string[]) => Promise<string>;

export class CommandRegistry {
  private commands: Map<string, CommandHandler> = new Map();
  private templateManager: SkillTemplateManager;
  private logger: Logger;
  private errorHandler: ErrorHandler;

  constructor(
    templateManager: SkillTemplateManager,
    logger: Logger,
    errorHandler: ErrorHandler,
  ) {
    this.templateManager = templateManager;
    this.logger = logger;
    this.errorHandler = errorHandler;
  }

  public registerCommand(name: string, handler: CommandHandler): void {
    if (this.commands.has(name)) {
      this.logger.warn(`Command '${name}' is being overwritten`);
    }
    this.commands.set(name, handler);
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
  ): Promise<string> {
    const handler = this.commands.get(name);
    if (!handler) {
      throw new Error(`Unknown command: ${name}`);
    }

    try {
      this.logger.debug(
        `Executing command: ${name} with args: ${args.join(", ")}`,
      );
      const result = await handler(args);
      return result;
    } catch (error) {
      this.errorHandler.handleError(error, `Command execution failed: ${name}`);
      throw error;
    }
  }

  public listCommands(): string[] {
    return Array.from(this.commands.keys());
  }

  public hasCommand(name: string): boolean {
    return this.commands.has(name);
  }
}
