export interface AuthOptions {
  cookiesPath: string;
  headless?: boolean;
}

export interface PostOptions {
  text: string;
  imagePaths?: string[];
  videoPath?: string;
  cookiesPath: string;
  headless?: boolean;
}

export interface VideoUploadInitResponse {
  upload_id: string;
  media_id: string;
  strategy: {
    chunk_size: number;
    threads: number;
    chunk_retry: number;
    chunk_delay: number;
  };
  auth: string; // The query string for subsequent requests
}

export interface VideoUploadChunkResponse {
  result: boolean;
  upload_id: string;
  media_id: string;
}

export interface MultimediaBatchResponse {
  data: {
    [key: string]: {
      screenshot?: {
        state: number; // 1 seems to be success/ready
        media_id: string;
        file_detail_value?: {
          width: number;
          height: number;
        };
      };
    };
  };
  ok: number;
}


