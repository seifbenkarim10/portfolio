# Portfolio

Personal site: freelance services and professional career on one page. Static output, no server, no database: free to host.

## Run it

```sh
bun install
bun run dev       # http://localhost:4321
bun run build     # static site in dist/
```

Astro 7 requires Node >= 22.23, so the scripts run Astro on Bun (`bun --bun`).

## Edit content

All text lives in `src/data/profile.ts` (profile, services, projects, experience, skills).
Colors are the CSS variables at the top of `src/styles/global.css`.

Optional files in `public/`, picked up on the next build:
- `photo.webp` (or `.jpg` / `.png`): square portrait, shown in the hero and used as the social preview image
- `cv.pdf`: adds a "Download CV" button. Use a version without phone number and date of birth.

## Contact form (free)

Create a free access key at https://web3forms.com and put it in `WEB3FORMS_ACCESS_KEY` in
`src/data/profile.ts`. While empty, the contact section shows email and LinkedIn only.

## Free hosting: Cloudflare Pages

1. Push this repo to GitHub.
2. Cloudflare dashboard → Workers & Pages → Create → Pages → connect the repo.
3. Build command `bun run build`, output directory `dist`.
4. You get `https://<project>.pages.dev` for free. A custom domain (~10 USD/year) can be added later.

Update `site` in `astro.config.mjs` to the final address.
