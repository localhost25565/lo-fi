/** SVG icons are imported as text and placed inline in the page. */
declare module "*.svg" {
  const text: string;
  export default text;
}
