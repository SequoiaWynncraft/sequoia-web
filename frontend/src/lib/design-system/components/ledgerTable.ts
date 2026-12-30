import type { Snippet } from "svelte";

export interface LedgerColumn<Row> {
  key: string;
  label: string;
  numeric?: boolean;
  sortable?: boolean;
  nameStyle?: boolean;
  headerColor?: string;
  value?: (row: Row) => string;
  sortValue?: (row: Row) => number | string | null;
  valueColor?: (row: Row) => string | null;
  color?: (row: Row) => string | null;
  secondary?: (row: Row) => string | null;
  secondaryColor?: (row: Row) => string | null;
  href?: (row: Row) => string | null;
  avatar?: (row: Row) => string | null;
  avatarAlt?: (row: Row) => string | null;
  icon?: (row: Row) => { src: string; alt: string } | null;
  cell?: Snippet<[Row]>;
}
