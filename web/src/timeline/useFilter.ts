// The search and the tags of one side of Timeline. Each side keeps its own while the other is open.
import { useState } from 'react';
import { tagsThere } from './tags';

export interface Filter {
  /** The box to search in is open. */
  searching: boolean;
  query: string;
  tags: string[];
  setQuery: (query: string) => void;
  setTags: (tags: string[]) => void;
  /** Opens the box, or closes it with what was in it. */
  toggleSearch: () => void;
  /** Hides nothing. */
  showAll: () => void;
}

const NONE = { searching: false, query: '', tags: [] as string[] };

export function useFilter(): Filter {
  const [at, setAt] = useState(NONE);
  return {
    ...at,
    tags: tagsThere(at.tags), // one that was deleted hides nothing, and does again once it is back
    setQuery: (query) => setAt((was) => ({ ...was, query })),
    setTags: (tags) => setAt((was) => ({ ...was, tags })),
    toggleSearch: () => setAt((was) => ({ ...was, searching: !was.searching, query: was.searching ? '' : was.query })),
    showAll: () => setAt(NONE),
  };
}
