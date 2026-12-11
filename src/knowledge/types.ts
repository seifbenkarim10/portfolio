/** One retrievable piece of knowledge about the site owner. */
export type Chunk = {
  id: string;
  title: string;
  /** Where a visitor can read more: a section of the site or a GitHub repository. */
  url: string;
  text: string;
};
