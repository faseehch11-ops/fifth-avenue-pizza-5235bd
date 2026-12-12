/** Serve generated assets through Netlify Image CDN instead of the full-resolution originals. */
export const cdn = (file: string, w: number, q = 72) => `/.netlify/images?url=/img/${file}&w=${w}&fm=webp&q=${q}`
export const srcSet = (file: string, widths: number[]) => widths.map((w) => `${cdn(file, w)} ${w}w`).join(', ')
