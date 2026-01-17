import { ApiClient } from './client';

export class {{pascalCase name}}Service {
  private client: ApiClient;

  constructor() {
    this.client = new ApiClient({ baseUrl: '{{baseUrl}}', authType: '{{authType}}' });
  }

  async execute() {
    return this.client.get('/health');
  }
}
