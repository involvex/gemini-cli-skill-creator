import * as winston from "winston";
import * as fs from "fs-extra";
import * as path from "path";

export enum LogLevel {
  ERROR = "error",
  WARN = "warn",
  INFO = "info",
  DEBUG = "debug",
}

export class Logger {
  private logger: winston.Logger;
  private logDir: string;

  constructor(logDir: string = path.join(__dirname, "..", "..", "logs")) {
    this.logDir = logDir;
    this.logger = this.initializeLogger();
  }

  private initializeLogger(): winston.Logger {
    const transports: winston.transport[] = [];

    // Try to add file transports
    try {
      transports.push(
        // Write all logs with importance level of `error` or less to `error.log`
        new winston.transports.File({
          filename: path.join(this.logDir, "error.log"),
          level: "error",
        }),
        // Write all logs with importance level of `info` or less to `combined.log`
        new winston.transports.File({
          filename: path.join(this.logDir, "combined.log"),
        }),
      );
    } catch (error) {
      // If file logging fails, we'll only use console logging
      console.warn(`Could not set up file logging:`, error);
    }

    // If we're not in production, log to the console with a simple format
    if (process.env.NODE_ENV !== "production") {
      transports.push(
        new winston.transports.Console({
          format: winston.format.combine(
            winston.format.colorize(),
            winston.format.simple(),
          ),
        }),
      );
    }

    return winston.createLogger({
      level: process.env.LOG_LEVEL || "info",
      format: winston.format.combine(
        winston.format.timestamp(),
        winston.format.errors({ stack: true }),
        winston.format.json(),
      ),
      defaultMeta: { service: "gemini-skill-creator" },
      transports,
    });
  }

  public error(message: string, meta?: Record<string, unknown>): void {
    this.logger.error(message, meta);
  }

  public warn(message: string, meta?: Record<string, unknown>): void {
    this.logger.warn(message, meta);
  }

  public info(message: string, meta?: Record<string, unknown>): void {
    this.logger.info(message, meta);
  }

  public debug(message: string, meta?: Record<string, unknown>): void {
    this.logger.debug(message, meta);
  }

  public log(
    level: LogLevel,
    message: string,
    meta?: Record<string, unknown>,
  ): void {
    this.logger.log(level, message, meta);
  }

  public setLogLevel(level: LogLevel): void {
    this.logger.level = level;
  }

  public async getRecentLogs(lines: number = 100): Promise<string[]> {
    try {
      const logFile = path.join(this.logDir, "combined.log");
      const content = await fs.readFile(logFile, "utf-8");
      const logLines = content
        .split("\n")
        .filter((line: string) => line.trim());
      return logLines.slice(-lines);
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : String(error);
      return [`Error reading logs: ${errorMessage}`];
    }
  }
}
