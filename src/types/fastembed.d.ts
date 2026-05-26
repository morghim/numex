declare module 'fastembed' {
  export const EmbeddingModel: Record<string, string> & { BGESmallEN: string };

  export class FlagEmbedding {
    static init(options: { model: string; showDownloadProgress?: boolean }): Promise<{
      queryEmbed(query: string): Promise<number[]>;
      embed(texts: string[], batchSize?: number): AsyncGenerator<number[][], void, unknown>;
    }>;
  }
}
