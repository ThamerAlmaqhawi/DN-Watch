# DN Watch

A small web page that shows how many more classes you can miss in each course before you get a DN (denied from the final exam). You enter the term dates, breaks and your weekly schedule, then click the sessions you missed.

Your data stays in your browser (localStorage). You can export it to a JSON file and import it again on another device.

## Running it

There is nothing to install. The page uses ES modules, and browsers do not load those from a `file://` path, so start a local server in the project folder:

```
python3 -m http.server 8080
```

`npm start` runs the same command. Then open http://localhost:8080.

## GitHub Pages

The page is static with no build step, so it works on GitHub Pages as it is. In the repository settings, under Pages, deploy from the `main` branch and the root folder.

## License

MIT, see [LICENSE](LICENSE).
