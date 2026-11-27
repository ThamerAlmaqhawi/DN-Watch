# DN Watch

A small web page that shows how many more classes you can miss in each course before you get a DN (denied from the final exam). You enter the term dates, breaks and your weekly schedule, then click the sessions you missed.

Your data stays in your browser (localStorage). You can export it to a JSON file and import it again on another device.

## Rules

The defaults come from the implementation rules of Articles 9 and 10 of the KFUPM undergraduate regulations:

- Unexcused absences above 20% of the scheduled lecture and lab sessions lead to a DN.
- Attendance below 2/3 of the scheduled sessions also leads to a DN. Excused absences count here too.

Source: https://bulletin.kfupm.edu.sa/academic-regulations/undergraduate-regulations/

Both values can be changed under Rules on the page, as a fraction (`2/3`), a percent (`20%`) or a decimal (`0.75`). Sessions marked as cancelled are left out of the total.

This is an unofficial student tool and is not affiliated with KFUPM.

## Running it

There is nothing to install. The page uses ES modules, and browsers do not load those from a `file://` path, so start a local server in the project folder:

```
python3 -m http.server 8080
```

`npm start` runs the same command. Then open http://localhost:8080.

## Usage

1. Enter the term start and end dates and add the breaks.
2. Add each course with its lecture and lab days. If labs start later than the first week, set the labs start date.
3. Click a session to mark it: A absent, E excused, C cancelled, and once more to clear it.
4. Each course shows how many classes you can still miss. Fill in the dates under Trip to see what being away would cost.
5. Export JSON now and then to keep a backup.

For example, a course with lectures on Sun, Tue and Thu from 2026-08-30 to 2026-12-10 and no breaks has 45 sessions. You can have at most 9 unexcused absences (20% of 45) and 15 absences in total (you must attend 30, which is 2/3 of 45). A 10th unexcused absence is a DN. With 14 excused absences you have 1 left.

## GitHub Pages

The page is static with no build step, so it works on GitHub Pages as it is. In the repository settings, under Pages, deploy from the `main` branch and the root folder.

## Tests

The logic in `src/core.js` and `src/store.js` has no DOM code and is tested with the Node test runner (Node 20 or newer):

```
npm test
```

## License

MIT, see [LICENSE](LICENSE).
