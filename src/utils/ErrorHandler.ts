import { Logger } from "./Logger";
import chalk from "chalk";

export class SkillCreatorError extends Error {
  public readonly code: string;
  public readonly isOperational: boolean;

  constructor(
    message: string,
    code: string = "GENERIC_ERROR",
    isOperational: boolean = true,
  ) {
    super(message);
    this.name = "SkillCreatorError";
    this.code = code;
    this.isOperational = isOperational;

    // Maintains proper stack trace for where our error was thrown
    Error.captureStackTrace(this, this.constructor);
  }
}

export class ErrorHandler {
  private logger: Logger;

  constructor(logger: Logger) {
    this.logger = logger;
  }

  public handleError(
    error: Error | SkillCreatorError | unknown,
    context?: string,
  ): string {
    let errorMessage: string;
    let errorCode: string;
    let isOperational: boolean;

    if (error instanceof SkillCreatorError) {
      errorMessage = error.message;
      errorCode = error.code;
      isOperational = error.isOperational;
    } else if (error instanceof Error) {
      errorMessage = error.message;
      errorCode = "RUNTIME_ERROR";
      isOperational = false;
    } else {
      errorMessage = String(error);
      errorCode = "UNKNOWN_ERROR";
      isOperational = false;
    }

    const fullContext = context ? `${context}: ${errorMessage}` : errorMessage;

    // Log the error
    const stack = error instanceof Error ? error.stack : undefined;
    if (isOperational) {
      this.logger.warn(fullContext, { errorCode, stack });
    } else {
      this.logger.error(fullContext, { errorCode, stack });
    }

    // Return user-friendly error message
    return this.formatErrorMessage(errorMessage, errorCode);
  }

  private formatErrorMessage(message: string, code: string): string {
    const coloredMessage = chalk.red(`Error (${code}): ${message}`);

    // Add suggestions based on error code
    const suggestion = this.getErrorSuggestion(code);
    if (suggestion) {
      return `${coloredMessage}\n${chalk.yellow(`Suggestion: ${suggestion}`)}`;
    }

    return coloredMessage;
  }

  private getErrorSuggestion(code: string): string | null {
    const suggestions: Record<string, string> = {
      TEMPLATE_NOT_FOUND:
        "Check if the template name is correct and the template exists. Use /list-templates to see available templates.",
      MISSING_REQUIRED_PARAMETERS:
        "Provide all required parameters for the skill creation. Check the template documentation for required fields.",
      SKILL_ALREADY_EXISTS:
        "Choose a different skill name or delete the existing skill first.",
      INVALID_PARAMETER_TYPE:
        "Ensure parameter values match their expected types (string, number, boolean, or valid choice).",
      FILESYSTEM_ERROR: "Check file permissions and available disk space.",
      VALIDATION_ERROR:
        "Review the skill configuration and ensure it follows the SKILL.md format requirements.",
      DEPENDENCY_ERROR:
        "Install missing dependencies or check your environment setup.",
      NETWORK_ERROR: "Check your internet connection and try again later.",
      PLUGIN_LOAD_ERROR:
        "Verify the plugin is compatible and properly configured.",
      UNKNOWN_COMMAND: "Use /help to see available commands.",
    };

    return suggestions[code] || null;
  }

  public createError(
    message: string,
    code: string = "GENERIC_ERROR",
    isOperational: boolean = true,
  ): SkillCreatorError {
    return new SkillCreatorError(message, code, isOperational);
  }

  public isOperationalError(error: Error): boolean {
    return error instanceof SkillCreatorError && error.isOperational;
  }

  public async getErrorReport(): Promise<string> {
    const recentLogs = await this.logger.getRecentLogs(50);
    const errorLogs = recentLogs.filter(
      log => log.includes('"level":"error"') || log.includes('"level":"warn"'),
    );

    if (errorLogs.length === 0) {
      return "No recent errors found.";
    }

    return `Recent Errors:\n${errorLogs.join("\n")}`;
  }
}
