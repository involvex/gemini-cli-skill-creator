import fetch from "node-fetch";

export interface ApiClientOptions {
  baseUrl: string;
  authType?: "none" | "bearer" | "apikey" | "oauth2";
}

export class ApiClient {
  constructor(private readonly options: ApiClientOptions) {}

  async get(path: string, headers: Record<string, string> = {}) {
    const response = await fetch(this.options.baseUrl + "/" + path, {
      headers,
    });
    return response.json();
  }
}
