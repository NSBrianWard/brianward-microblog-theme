# Brian Ward Theme for Micro.blog

Exported from DukeNukemUI (File ▸ Export ▸ Micro.blog Theme…), version 1.0.107.
Export again to update it: DukeNukemUI raises the version in `plugin.json`
whenever something changed, which is how Micro.blog knows to update it.

## What's here

- `layouts/`: Hugo templates made from the project's pages. The home page is
  `index.html`, each post `_default/single.html`, each category
  `_default/term.html`, and the archive and photos pages Micro.blog's
  `list.archivehtml.html` and `list.photoshtml.html`. Shared blocks are
  partials in `partials/dnui/`. Other pages have their parts in
  `partials/dnui/pages/`, a layout in `dnui/` and a small page in
  `content/dnui/` giving its address; a page made in Micro.blog at the
  same address gets the same design (`page/single.html`).
- `static/`: the site's styles (`dnui/site.css`), the scripts its pages use,
  and the project's files (`assets/`).
- `plugin.json`: the plug-in's name and version. `theme.toml`: the same for
  Hugo.

The templates are written for Hugo 0.117.0 (Micro.blog ▸ Design ▸
Hugo version) and kept to what Hugo 0.91.0, Micro.blog's
default, can build too.

## Publishing it (by hand)

DukeNukemUI doesn't publish the theme. To use it:

1. Make a GitHub repository for this folder and push it (for example
   `git init`, `git add .`, `git commit`, then push to a new repository).
2. Try it on a test blog first. In Micro.blog, either install it as a
   plug-in from the repository (Plug-ins), or make a custom theme from it
   (Design ▸ Edit Custom Themes ▸ New Theme, giving the repository's
   address). Check Micro.blog's help for how plug-ins from your own
   repository are installed.
3. Pages: installed as a plug-in, the theme makes its pages itself (its
   `content/dnui` pages), so remove pages of the same address from
   Micro.blog's Pages. As a custom theme, Micro.blog doesn't use the
   theme's content: make each page in Micro.blog instead (Pages ▸ New
   Page, titled so its address matches, such as Projects for
   `/projects/`), and the theme gives it its design.
4. Later exports raise the version; push them and Micro.blog updates the
   plug-in.
