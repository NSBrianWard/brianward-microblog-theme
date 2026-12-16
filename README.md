# Brian Ward Theme for Micro.blog

Exported from DukeNukemUI (File ▸ Export ▸ Micro.blog Theme…), version 1.0.0.
Export again to update it: DukeNukemUI raises the version in `plugin.json`
whenever something changed, which is how Micro.blog knows to update it.

## What's here

- `layouts/`: Hugo templates made from the project's pages. The home page is
  `index.html`, each post `_default/single.html`, each category
  `_default/term.html`, and the archive and photos pages Micro.blog's
  `list.archivehtml.html` and `list.photoshtml.html`. Shared blocks are
  partials in `partials/dnui/`. Other pages have a layout in `dnui/` and a
  small page in `content/dnui/` giving its address.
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
3. Pages the theme now makes (its `content/dnui` pages) replace pages of the
   same address on Micro.blog: remove those from Micro.blog's Pages so they
   don't clash.
4. Later exports raise the version; push them and Micro.blog updates the
   plug-in.
