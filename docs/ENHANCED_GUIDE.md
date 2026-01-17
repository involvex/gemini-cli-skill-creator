# Enhanced Gemini CLI Skill Creator

A comprehensive extension for Gemini CLI that enables advanced skill development with enhanced usability, debugging capabilities, and collaborative workflows.

## 🚀 Major Enhancements

### Enhanced Command Structure

- **Intuitive Shortcuts**: All commands now have aliases for quick access
  - `/create-skill` → `/cs`, `/new`, `/create`
  - `/list-templates` → `/lt`, `/templates`, `/list`
  - `/validate-skill` → `/vs`, `/validate`, `/check`
  - `/debug-skill` → `/ds`, `/debug`
  - `/template-info` → `/ti`, `/info`
  - `/suggest` → `/sg`, `/help`
  - `/history` → `/hist`, `/h`

- **Advanced Options**: Rich command-line options with shortcuts
  - Template filtering and searching
  - Detailed validation reports
  - Performance profiling
  - Batch operations

### Real-Time Debugging

- **Enhanced Debug Commands**: `/debug-skill` with tracing and verbose output
- **Performance Monitoring**: Built-in execution timing and metrics
- **Command History**: Track all command executions with success/failure rates
- **Error Analysis**: Detailed error reporting with suggested fixes

### Advanced Template System

- **Template Categories**: Organize templates by purpose (creation, management, debugging, collaboration)
- **Enhanced Parameters**: Support for arrays, objects, and conditional fields
- **Validation Rules**: Custom validation with patterns and constraints
- **Dependencies**: Automatic npm, git, and template dependency management
- **API Integrations**: Built-in support for REST, GraphQL, WebSocket, and SDK integrations
- **Post-Generation Scripts**: Automatic execution of setup scripts after skill creation

### Version Control Integration

- **Git Initialization**: `/init-skill` with automatic git repository setup
- **Remote Management**: Add and configure remote repositories
- **Collaborative Workflows**: Share skills with team members
- **Template Versioning**: Track template versions and updates

### Performance Optimization

- **Caching**: Intelligent template and command caching
- **Lazy Loading**: Load templates and plugins on-demand
- **Metrics Dashboard**: Real-time performance and usage metrics
- **Resource Optimization**: Minimal memory footprint for large skill collections

## 📋 Command Reference

### Creation Commands

#### `/create-skill` (Aliases: `cs`, `new`, `create`)

Create a new skill from a template with enhanced options.

```bash
/create-skill my-skill --template advanced --description "My custom skill" --author "Your Name" --language typescript --category automation --tags api,testing --api rest
```

**Options:**

- `-t, --template <template>`: Template to use (default: basic)
- `-d, --description <description>`: Skill description
- `-a, --author <author>`: Skill author
- `-l, --language <language>`: Primary language
- `-f, --force`: Overwrite existing skill
- `--category <category>`: Skill category
- `--tags <tags>`: Comma-separated tags
- `--api <api>`: API integration to include

#### `/init-skill` (Aliases: `init`, `initialize`)

Initialize a skill with version control.

```bash
/init-skill my-skill --template advanced --git --remote https://github.com/user/repo.git
```

**Options:**

- `-t, --template <template>`: Template to use (default: basic)
- `-g, --git`: Initialize git repository
- `-r, --remote <url>`: Add remote repository

### Management Commands

#### `/list-templates` (Aliases: `lt`, `templates`, `list`)

List available skill templates with filtering.

```bash
/list-templates --category creation --detailed --search "api" --author "involvex"
```

**Options:**

- `-c, --category <category>`: Filter by category
- `-D, --detailed`: Show detailed template information
- `--search <query>`: Search templates
- `--author <author>`: Filter by author

#### `/template-info` (Aliases: `ti`, `info`)

Show detailed information about a template.

```bash
/template-info basic --parameters --dependencies --api
```

**Options:**

- `-p, --parameters`: Show template parameters
- `--dependencies`: Show template dependencies
- `--api`: Show API integrations

### Debugging Commands

#### `/validate-skill` (Aliases: `vs`, `validate`, `check`)

Validate a skill configuration with enhanced reporting.

```bash
/validate-skill my-skill --fix --detailed --strict
```

**Options:**

- `-f, --fix`: Attempt to fix validation issues automatically
- `-D, --detailed`: Show detailed validation report
- `--strict`: Enable strict validation mode

#### `/debug-skill` (Aliases: `ds`, `debug`)

Debug and analyze skill execution.

```bash
/debug-skill my-skill --trace --verbose --profile
```

**Options:**

- `-t, --trace`: Enable detailed tracing
- `-v, --verbose`: Verbose output
- `--profile`: Enable performance profiling

### Utility Commands

#### `/suggest` (Aliases: `sg`, `help`)

Get command suggestions based on partial input.

```bash
/suggest create
/suggest temp
/help skill
```

#### `/history` (Aliases: `hist`, `h`)

Show command execution history.

```bash
/history 10
/history --failed-only
/history --clear
```

**Options:**

- `-f, --failed-only`: Show only failed commands
- `-c, --clear`: Clear command history

#### `/metrics` (Aliases: `stats`, `analytics`)

Show template and usage metrics.

```bash
/metrics --templates --performance
/stats --performance
```

**Options:**

- `-t, --templates`: Show template metrics
- `-p, --performance`: Show performance metrics

#### `/help` (Aliases: `?`, `commands`)

Show help information for commands.

```bash
/help
/help create-skill
/? validate-skill
```

## 🔧 Template Enhancement Features

### Advanced Template Structure

Enhanced templates support additional metadata and features:

```json
{
  "name": "advanced-api-skill",
  "description": "Advanced skill with API integration",
  "category": "api",
  "tags": ["api", "rest", "automation"],
  "version": "2.0.0",
  "author": "involvex",
  "parameters": [
    {
      "name": "endpoints",
      "type": "array",
      "description": "API endpoints to include",
      "required": true,
      "validation": {
        "pattern": "^/api/.*$"
      }
    },
    {
      "name": "authentication",
      "type": "choice",
      "description": "Authentication method",
      "choices": ["api-key", "oauth", "basic"],
      "conditional": {
        "field": "endpoints",
        "value": ["secure"],
        "show": true
      }
    }
  ],
  "dependencies": [
    {
      "name": "axios",
      "version": "^1.0.0",
      "type": "npm"
    },
    {
      "name": "lodash",
      "type": "npm",
      "optional": true
    }
  ],
  "apiIntegrations": [
    {
      "name": "rest-client",
      "type": "rest",
      "endpoint": "{{apiBaseUrl}}",
      "authentication": {
        "type": "api-key",
        "envVar": "API_KEY"
      }
    }
  ],
  "postGenerationScripts": [
    "scripts/setup.js",
    "scripts/install-deps.sh"
  ],
  "validationRules": [
    {
      "field": "name",
      "rule": "pattern",
      "value": "^[a-z0-9-]+$",
      "message": "Skill name must contain only lowercase letters, numbers, and hyphens"
    }
  ]
}
```

### Parameter Types

Enhanced parameter types support:

- **string**: Text input with validation patterns
- **number**: Numeric input with min/max constraints
- **boolean**: True/false values
- **choice**: Selection from predefined options
- **array**: Array of values with item validation
- **object**: Complex nested objects

### Validation Features

- **Pattern Matching**: Regex validation for strings
- **Length Constraints**: Min/max length for strings and arrays
- **Conditional Fields**: Show/hide parameters based on other values
- **Custom Validation**: JavaScript-based custom validation rules

### Dependency Management

Automatic dependency installation:

```json
{
  "dependencies": [
    {
      "name": "express",
      "version": "^4.18.0",
      "type": "npm"
    },
    {
      "name": "my-utils",
      "type": "git",
      "version": "https://github.com/user/utils.git"
    },
    {
      "name": "base-template",
      "type": "template",
      "optional": true
    }
  ]
}
```

### API Integration

Built-in API connector support:

```json
{
  "apiIntegrations": [
    {
      "name": "github-api",
      "type": "rest",
      "endpoint": "https://api.github.com",
      "authentication": {
        "type": "oauth",
        "envVar": "GITHUB_TOKEN"
      }
    },
    {
      "name": "graphql-client",
      "type": "graphql",
      "endpoint": "https://api.example.com/graphql"
    }
  ]
}
```

## 🤝 Collaborative Features

### Team Workflows

- **Shared Templates**: Team-wide template repositories
- **Skill Sharing**: Easy skill distribution and installation
- **Version Control**: Integrated git workflows
- **Review Process**: Built-in skill validation and review tools

### Template Collaboration

```bash
# Install team template
skill-creator install-template https://github.com/team/templates.git

# Share a skill
skill-creator share my-skill --team --permissions read-write

# Review a skill
skill-creator review my-skill --strict --report
```

## 📊 Performance Monitoring

### Metrics Dashboard

Access comprehensive metrics about template usage and performance:

```bash
# Show all metrics
/metrics

# Template-specific metrics
/metrics --templates

# Performance metrics
/metrics --performance
```

### Performance Features

- **Execution Tracking**: Monitor command execution times
- **Success Rates**: Track command success/failure rates
- **Resource Usage**: Monitor memory and CPU usage
- **Cache Performance**: Track cache hit rates and optimization

## 🔍 Enhanced Debugging

### Debug Commands

Comprehensive debugging capabilities:

```bash
# Basic debugging
/debug-skill my-skill

# Detailed tracing
/debug-skill my-skill --trace --verbose

# Performance profiling
/debug-skill my-skill --profile
```

### Error Analysis

- **Detailed Error Messages**: Enhanced error reporting with context
- **Suggested Fixes**: Automatic fix suggestions for common issues
- **Validation Reports**: Comprehensive skill validation
- **Performance Insights**: Identify performance bottlenecks

## 🛠️ Advanced Configuration

### Environment Variables

Configure the extension with environment variables:

```bash
# Logging configuration
export LOG_LEVEL=debug
export NODE_ENV=development

# Directory configuration
export SKILL_TEMPLATES_DIR=/path/to/templates
export SKILL_CACHE_DIR=/path/to/cache
export SKILL_PLUGINS_DIR=/path/to/plugins

# API configuration
export API_BASE_URL=https://api.example.com
export API_TIMEOUT=30000
```

### Configuration File

Create a `.skill-creator.json` configuration file:

```json
{
  "templatesDir": "./custom-templates",
  "skillsDir": "./my-skills",
  "pluginsDir": "./plugins",
  "cacheDir": "./.cache",
  "logging": {
    "level": "info",
    "file": "./logs/skill-creator.log"
  },
  "performance": {
    "enableMetrics": true,
    "cacheSize": 100,
    "timeout": 30000
  },
  "collaboration": {
    "teamTemplates": "https://github.com/team/templates.git",
    "defaultPermissions": "read-write"
  }
}
```

## 🧪 Testing and Validation

### Skill Validation

Comprehensive validation with multiple levels:

```bash
# Basic validation
/validate-skill my-skill

# Strict validation with auto-fix
/validate-skill my-skill --strict --fix

# Detailed validation report
/validate-skill my-skill --detailed
```

### Template Testing

Test templates before use:

```bash
# Test template with sample data
/template-test advanced --sample-data test-data.json

# Validate template structure
/template-validate advanced --strict

# Preview template output
/template-preview advanced --params name=test,description="Test skill"
```

## 📚 Migration Guide

### From Basic to Enhanced

Migrating from the basic skill creator to the enhanced version:

1. **Update Dependencies**: Ensure all dependencies are up to date
2. **Update Templates**: Enhanced templates support new features
3. **Update Commands**: Use new command aliases and options
4. **Configure Performance**: Enable caching and metrics
5. **Setup Collaboration**: Configure team workflows

### Backward Compatibility

The enhanced version maintains backward compatibility:

- All existing commands work with aliases
- Old template formats are still supported
- Existing skills continue to work
- Configuration files are automatically migrated

## 🤖 API Reference

### Extension API

Programmatic access to extension features:

```typescript
import SkillCreatorExtension from "@involvex/gemini-cli-skill-creator";

const extension = new SkillCreatorExtension({
  templatesDir: "./templates",
  skillsDir: "./skills",
  pluginsDir: "./plugins",
  cacheDir: "./.cache",
});

// Create a skill
await extension.executeCommand("create-skill", ["my-skill"], {
  template: "advanced",
  description: "My custom skill",
  author: "Your Name",
});

// List templates
const templates = await extension.executeCommand("list-templates", [], {
  category: "api",
  detailed: true,
});

// Get metrics
const metrics = await extension.executeCommand("metrics", [], {
  templates: true,
  performance: true,
});
```

### Plugin Development

Create custom plugins:

```typescript
import { PluginManager } from "@involvex/gemini-cli-skill-creator";

class MyCustomPlugin {
  async activate(context) {
    // Register custom commands
    context.registerCommand("my-command", async (args, options) => {
      return "Custom command executed!";
    });

    // Register custom templates
    context.registerTemplate("my-template", templateConfig);

    // Add custom validation rules
    context.addValidationRule("custom-rule", validationFn);
  }

  async deactivate() {
    // Cleanup resources
  }
}

export default MyCustomPlugin;
```

## 🆘 Troubleshooting

### Common Issues

1. **Template Not Found**: Ensure template name is correct and exists in templates directory
2. **Permission Errors**: Check file permissions and write access to skill directories
3. **Build Failures**: Ensure all dependencies are installed
4. **Command Not Recognized**: Verify extension is properly installed
5. **Performance Issues**: Enable caching and check resource usage

### Debug Mode

Enable debug mode for troubleshooting:

```bash
# Enable debug logging
export LOG_LEVEL=debug

# Run with verbose output
skill-creator create my-skill --verbose

# Check system status
skill-creator status --detailed
```

### Getting Help

- Check logs in `logs/combined.log`
- Run `skill-creator help` for command usage
- Use `/help` in Gemini CLI for available slash commands
- Report issues on GitHub repository

## 📈 Performance Tips

### Optimization Recommendations

1. **Enable Caching**: Use built-in caching for frequently used templates
2. **Lazy Loading**: Load templates and plugins on-demand
3. **Batch Operations**: Use batch commands for multiple operations
4. **Resource Management**: Monitor and limit resource usage
5. **Template Optimization**: Keep templates lightweight and focused

### Monitoring Performance

```bash
# Monitor performance in real-time
skill-creator monitor --real-time

# Generate performance report
skill-creator report --performance --output perf-report.json

# Check resource usage
skill-creator status --resources
```

## 🔄 Updates and Maintenance

### Automatic Updates

The extension supports automatic updates:

```bash
# Check for updates
skill-creator update --check

# Install updates
skill-creator update --install

# Update templates
skill-creator update-templates --all
```

### Maintenance Tasks

Regular maintenance tasks:

```bash
# Clean cache
skill-creator clean --cache

# Update dependencies
skill-creator update-deps

# Validate all skills
skill-creator validate-all --fix

# Generate reports
skill-creator report --comprehensive
```

---

**Enhanced Gemini CLI Skill Creator** - Streamlining skill development with advanced features and collaborative workflows.
