# Contributing

Thank you for looking. What helps most right now:

- **Issues**: a place that does not load, a story that does not play, a layer that lies about its data, a legend that
  is unclear, a page that fails with a screen reader or without a mouse. Say what you did, what you expected, what
  happened, and the browser.
- **Stories and places**: if you publish one, tell us. A story that someone else made without our help is the best
  proof the project works.
- **Data sources**: a source is welcome when its license is written down (open, A; non-commercial, B), with the link.
  We do not add a source whose license we cannot read.

## Code contributions

Pull requests are welcome. Open an issue first for a large change, so we agree on it before you write it; small fixes
need no issue.

Contributions are accepted under the Developer Certificate of Origin (https://developercertificate.org): by adding a
`Signed-off-by: Your Name <you@example.com>` line to each commit (`git commit -s`), you certify that you wrote the
change or have the right to submit it under the project's licenses. Code is contributed under Apache-2.0, content
(stories, texts, derived data, documentation) under CC BY 4.0, the same terms as the rest of the repository
(`LICENSING.md`). Nothing else needs signing.

## Rules the code follows

- Nothing is invented: a value that is missing is shown as missing, never as zero.
- Every layer and chart has a text or table alternative; keyboard use, labels, contrast and reduced motion are
  checked.
- Texts are American English and, for the example, also in Romanian.
- From `apps/viewer/`, `npm test`, `npm run check:stories`, `npm run lint`, `npm run licenses` and `npm run build` pass before a pull request
  (tests, lint, licenses, types and build).
