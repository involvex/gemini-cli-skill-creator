export class {{pascalCase name}}Connector {
  constructor(private readonly databaseType: string = '{{databaseType}}') {}

  async connect() {
    console.log('Connecting to', this.databaseType);
  }
}
