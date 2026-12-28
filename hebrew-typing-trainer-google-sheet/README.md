# Typing results in a Google Sheet

The Hebrew Typing Trainer can keep statistics, progress, badges and the last 20 texts of all devices together in a Google Sheet.
`Code.gs` is the script that belongs in that sheet. It receives the results of each device and merges them. It is free
and runs in your own Google account. Use a sheet of its own, not the one of the Hebrew Reader.

## Set it up once (on a computer)

1. Create a new Google Sheet, for example "Hebrew Typing Trainer Results".
2. In the sheet, choose **Extensions > Apps Script**. Replace the text there with the content of [Code.gs](Code.gs) and save.
3. Choose the function `setup` in the toolbar and press **Run**. Google asks you to authorise the script. It only
   gets access to this one sheet.
4. Choose **Deploy > New deployment**, type **Web app**, execute as **Me**, access **Anyone**. Press **Deploy** and copy the web app address.
5. In the sheet, open the tab **Connect** and paste the address into cell B2.

## Connect a device

Open the sheet on the device, go to the tab **Connect** and tap the link in cell B4. The app opens and asks before it
connects. You can also use the cloud button in the app: **Copy link for another device**.

If the trainer is installed as an app and the link opens in the browser instead, copy the link, open the installed app,
press the cloud button and paste it there.

**Keep the link private.** Whoever has it can read and change the results. Never put it in this repo. If it got into
the wrong hands, run the function `newKey` in the script and connect your devices again.

## Update the script

Needed once if you set up the sheet before 28 December 2026, so that the recent texts are shared too. Do this on a computer:

1. Open your sheet and choose **Extensions > Apps Script**.
2. Replace the whole text there with the content of [Code.gs](Code.gs) and save.
3. Choose **Deploy > Manage deployments**, press the pencil (**Edit**), set Version to **New version** and press **Deploy**.
   Do not use "New deployment": that makes a new address, and your devices would stay with the old script.
4. In the app, press the cloud button and then **Sync now**.

You do not have to run `setup` again or connect your devices again. The tab **Texts** is made at the next sync.

## Good to know

- The results already on a device are added to the sheet when it connects. Nothing is replaced.
- **Sessions** has one row per text, **Letters** the letter statistics per text, **Badges** the earliest date of each badge.
- **Texts** has the last 20 texts you typed, with the full text in a hidden column. A text you remove in the app is removed on all devices.
- The tabs are for reading, charts and your own calculations on another tab. Changes made in them by hand do not reach the app,
  and a row that is removed by hand comes back.
- The two "Reset all" buttons in the app's settings delete the results in the sheet and on all connected devices.
- Settings (daily goal, theme, keyboard and so on) stay separate on each device.
