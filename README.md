# HisaabLekhaa

Split bills with friends and manage your own money, in one linked app. It is plain HTML and JavaScript with no build step. It works on one phone without an account; connect a free Firebase project and groups sync live between phones.

## Put it on GitHub Pages

1. Create a public repository on GitHub, for example `hisaablekhaa`.
2. Choose **Add file > Upload files** and add every file in this folder, including the `src` folder.
3. Open **Settings > Pages**, set the source to **Deploy from a branch**, then pick `main` and `/ (root)`.
4. After a minute or two the app is at `https://YOUR-USERNAME.github.io/hisaablekhaa/`.

On a phone, open that address and choose **Add to Home screen** to install it. It then works offline.

## Turn on live sync

You do this once. Friends only need the invite link and a Google account. Firebase sometimes moves its menus, so names may differ slightly.

1. **Create a project.** Go to <https://console.firebase.google.com>, create a project, and stay on the free Spark plan. Google Analytics is not needed.
2. **Turn on Google sign-in.** Open **Security > Authentication** (or **Build > Authentication**), then **Sign-in method**, enable **Google** and save.
3. **Allow your site.** In **Authentication > Settings > Authorized domains**, add `YOUR-USERNAME.github.io`, without `https://` or `/hisaablekhaa`.
4. **Create the database.** Open **Databases & Storage > Firestore** (or **Build > Firestore**) and create a database. Choose Standard edition if asked, keep the ID `(default)`, pick a location near you such as Mumbai (`asia-south1`), and start in **production mode**. The location cannot be changed later.
5. **Publish the rules.** In Firestore, open **Rules**, replace everything with the contents of `firestore.rules`, and publish. This step keeps each group private.
6. **Copy the config.** In **Project settings > General > Your apps**, add a web app (`</>`). Copy the `const firebaseConfig = { ... };` block only, not the `import` lines.
7. **Paste it.** On GitHub, open `firebase-config.js`, edit it, replace the empty block with yours, and commit.

Then open the app, open a group or money book, tap the share button and choose **Turn on live sync** (or **Turn on backup**). Send the invite link to the others.

The config values are public by design and are not a password. The rules protect the data.

### Check it before real use

1. Turn on live sync for a test group and join it from a second Google account.
2. Add an expense on each phone and check it appears on the other.
3. Remove the second person, add another expense, and check they do not receive it.
4. Do the same with a test money book before putting real balances in.

### If something goes wrong

| Message | Fix |
|---|---|
| Add ... to Authorized domains | Step 3 |
| Turn on Google sign-in | Step 2 |
| Firebase refused this | Step 5 |
| Not set up on this site yet | Step 7: check for a missing quote or comma |
| Sign-in window does not open or finish | Open the site in Chrome or Safari, not inside another app |

## How Split and Money are linked

| What happens | Your spending | Your account |
|---|---|---|
| You pay a ₹1,000 bill split 4 ways | +₹250 | −₹1,000 |
| A friend pays that bill | +₹250 | No change |
| A friend pays you back ₹250 | No change | +₹250 |
| You move ₹500 from bank to cash, or pay a card bill | No change | Moves between accounts |

- Group expenses are read straight from the group, so edits and deletes show up in both tabs.
- To start in Money, add an entry and pick a group under **Split with a group**.
- To start in Split, add the expense and pick the account you paid from.
- Untick a group in **Money > Accounts** to keep it out of your totals.
- An account balance is what you typed on that day plus entries dated from then on.
- Friends in your groups never see your accounts, income or budgets.

## Back up Money, or share it with family

Money is kept in books. Everyone starts with one private book, stored only on their phone. Backup is a choice for each book.

- **Back up:** open the book, tap the share button and turn on backup. Sign in on another phone to get it back.
- **Family book:** tap the book name at the top of Money, choose **New book**, turn on backup, then **Invite family**. Your personal book stays separate.
- Everyone invited can see, add, change and delete everything in that book. There is no view-only access.
- To count your share of a group in a family book, tick that group in **Money > Accounts**. The family then sees your side of those expenses, even if they are not in the group. Untick it to delete that copy from Firebase.
- The owner can remove people. That also replaces the invite link.
- **Whoever runs the Firebase project can see every backed-up book on the site**, including balances and income. Tell people this before they turn it on.

## Updating from an earlier version

Upload the new files over the old ones, but **keep your own `firebase-config.js`** if you have already filled it in. `firestore.rules` has not changed, and money books use the same rules as groups. Money entries you already have move into a book called My money.

## Settings

- **Bookkeeping:** your own categories with icons, accounts, money books, budgets
- **Quick entry:** one-line entry, bank messages, repeating entries, CSV import from a bank or another app
- **Preferences:** default currency, month start day, calendar, calculator, comma and paise display, sound
- **Display:** light or dark, text size, English or Hindi
- **Data:** backup and restore, export, PIN lock, links for other apps, delete all data
- **Android app only:** daily reminder, home screen widget, notification shortcut, app icon colour, daily backup to a folder

Links for other apps look like `https://YOUR-USERNAME.github.io/hisaablekhaa/#add?amount=240&desc=Tea&cat=food`. In the Android app use `hisaablekhaa://add?amount=240&desc=Tea&cat=food`. They fill in the form; nothing is saved until you tap Save.

The privacy policy and terms in Settings are plain-language drafts. Add your name and contact details, and have them checked, before you offer the app to the public.

## Features

- Optional Firebase backup for Money, and shared family books
- Money tab with accounts, cards, income, spending, transfers, monthly budgets and CSV export
- Split equally, by amount, percent, shares, equal plus extras, or item by item with tax and discount
- One or several payers for each expense
- No limit on how many expenses you add in a day
- Bill scanning: reads items, tax, discount, total, shop and date from a photo
- Expenses in other currencies, with the market rate for that day filled in, or your own rate
- A saved default split for each group
- Entries from bank and UPI messages: automatic in the Android SMS edition, by sharing or pasting elsewhere
- Charts by day or month, spending through the month, and by category
- Weekly and monthly repeating expenses
- Simplified settling with fewer payments, or the original person-to-person debts
- UPI payment links for groups in INR
- Spending by category, person and month
- Share a group by link or file, CSV export, and full backup

## Good to know

- Groups are saved in the browser on each device. Live groups are also stored in your Firebase project. Save a backup from Settings for the rest.
- Live groups work offline and catch up later. If two people edit the same expense, the newest edit wins.
- Anyone with an invite link can join, so share it only with the group. The owner can remove people, which also replaces the link.
- The project owner can see all synced data in the Firebase console, UPI IDs included.
- Anyone who finds your site can sign in and make groups of their own, which counts towards your free quota. They cannot see your groups or books.
- **Send copy as link** still exists for people who do not want to sign in. It does not update by itself.
- Bill scanning runs on the phone and the photo is not uploaded. The first scan downloads about 7 MB from your own site; later scans work offline. It reads printed English bills best. Always check the prices. Handwritten bills and bills in other scripts will not read well.
- Exchange rates come from the free [currency-api](https://github.com/fawazahmed0/exchange-api) project, once a day. Your bank or card rate will differ. Only the currency and date are requested, never your amounts.
- Bank messages are read on the phone only. In a backed-up money book, the entry made from a message is stored in Firebase like any other, but the message text is not.
- Default splits are saved on each phone, not shared with the group.
- The app does not move money or check that a payment happened. Some UPI apps refuse payment links opened from a browser; use **Copy UPI ID** instead.

## Files

| File | Purpose |
|---|---|
| `index.html` | The whole app |
| `money.js` | Money tab |
| `sms.js` | Reads bank and UPI messages |
| `settings.js`, `lang.js` | Settings screens and Hindi |
| `tools.js`, `bill.js` | Scanning, exchange rates, saved splits and charts |
| `ocr-main.js`, `ocr-worker.js`, `ocr-core.js`, `eng.traineddata.gz` | Bill reader, Tesseract.js 7 (Apache 2.0) with English data. Keep these names |
| `live.js` | Live sync |
| `live-sdk.js` | Firebase library, bundled. Source in `src/` |
| `firebase-config.js` | Your Firebase project details |
| `firestore.rules` | Access rules to paste into Firebase |
| `sw.js` | Offline support |
| `manifest.webmanifest`, `icon.png` | Home screen install |

## New in 0.4

- **Split home** has three tabs: Groups, Friends (one balance per person across all groups) and Activity.
- **Group page**: who owes you, plus Settle up, Totals, Whiteboard, Export and Import.
- **Comments** on every expense, with who added or changed it. **Search** covers all groups.
- **Settings** has a Split tab and a Money tab. Settings used by both are listed below them.
- **Import from Splitwise**: open the group in Splitwise, tap Export, then choose the CSV in Settings, Split, Import from Splitwise. Balances are compared with the total line in the file, and importing the same file twice does not add anything twice.
- Friends are matched by name, so the same person should have the same name in each group.
- Activity alerts show only while the app is open. There are no emails or push notifications.
- `firestore.rules` did not change. If you already published them, leave them as they are.
