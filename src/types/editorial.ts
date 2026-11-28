export interface CategoryItem {
  id: number;
  name: string;
  slug: string;
  count: number;
  description?: string;
}

export interface ArticleSummary {
  id: number;
  slug: string;
  title: string;
  excerpt: string;
  date: string;
  modified: string;
  link: string;
  authorName: string;
  featuredImage: string | null;
  featuredImageAlt: string;
  categories: Array<{ id: number; name: string; slug: string }>;
  readingTimeMinutes: number;
}

export type InlineNode =
  | { type: 'text'; text: string }
  | { type: 'strong'; children: InlineNode[] }
  | { type: 'em'; children: InlineNode[] }
  | { type: 'link'; href: string; children: InlineNode[] }
  | { type: 'break' };

export type ContentBlock =
  | { type: 'paragraph'; children: InlineNode[]; isSmall?: boolean }
  | { type: 'heading'; level: 2 | 3 | 4; text: string; id: string }
  | { type: 'blockquote'; paragraphs: InlineNode[][] }
  | { type: 'list'; ordered: boolean; items: InlineNode[][] }
  | { type: 'image'; src: string; alt: string; caption?: string }
  | { type: 'embed'; url: string; label: string }
  | { type: 'divider' };

export interface ArticleDetail extends ArticleSummary {
  blocks: ContentBlock[];
  plainText: string;
  tags: Array<{ id: number; name: string; slug: string }>;
  related: ArticleSummary[];
}

export interface PostsResponse {
  posts: ArticleSummary[];
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  fetchedAt: string;
}

export interface UpdatesResponse {
  newCount: number;
  latestDate: string | null;
  latestPosts: ArticleSummary[];
  checkedAt: string;
}

export type ReadingTheme = 'light' | 'sepia' | 'dark';

export interface ReaderSettings {
  theme: ReadingTheme;
  fontSizeStep: number; // 0 (16px), 1 (18px), 2 (20px), 3 (22px)
  serifBody: boolean;
}
