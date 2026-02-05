export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  imageUrl?: string;
  timestamp: Date;
}

export interface Project {
  id: string;
  name: string;
  imageUrl: string;
  timestamp: number;
}

export interface ThumbnailState {
  currentImageUrl: string | null;
  history: ChatMessage[];
  isProcessing: boolean;
}