export interface DirectoryPerson {
  alias: string;
  name: string;
  email: string;
}

/** Looks people up in a company directory. Built in: `manual`; a company can add its own. */
export interface DirectoryProvider {
  /** True when this provider can search; `manual` can't, so the People page only adds by hand. */
  searchable: boolean;
  /** People whose name or alias matches the text. Never throws for odd input. */
  search(query: string): Promise<DirectoryPerson[]>;
  get(alias: string): Promise<DirectoryPerson | null>;
}
