# FreeCell

Play FreeCell in your browser with a mouse, touchscreen, or keyboard. The game includes 600 deals with verified solutions, daily challenges, and a standalone HTML build you can play offline. Your browser saves the current deal, preferences, and statistics locally.

![FreeCell showing Expert deal 10019 with all 52 cards face up, four empty free cells, and four suit foundations](docs/freecell.png)

To try the deal pictured above, choose **New Game → Classic**, enter **10019** under **Play a numbered deal**, and select **Play**. The ace of spades is ready to move from the seventh column to its foundation.

## How to play

Build the four foundations at the top right from ace to king, one suit per pile. In the eight columns, stack cards in descending order and alternate red and black. Each free cell at the top left can hold one card. Keeping cells and columns empty lets you move longer sequences.

Drag a card or a sequence to its destination. Click or tap a card for an automatic move. In **Settings**, you can switch to selecting the source and destination separately, change the table theme, or turn off automatic foundation moves and card animations.

Choose **Hint** to highlight a move. With single tap enabled, tap any highlighted card to make the suggested move. When **Finish** appears, it completes the remaining foundation moves in one action.

If another tab saves a change, this tab switches to temporary play. Choose **Reload** above the board to load the latest saved game. Reloading discards any temporary moves in this tab.

| Key | Action |
| --- | --- |
| Arrow keys | Navigate the board |
| Space or Enter | Play the focused card or confirm a destination |
| Z / Y | Undo / redo |
| H | Show a hint |
| Escape | Cancel a selection or dismiss a dialog |

Select **Difficulty** above the cards to start a new deal from Easy through Master. Open **New Game** for numbered deals, the **Daily** calendar, or **Star Club**, where completing goals unlocks more challenge packs.

## Run locally

With [Node.js 24](https://nodejs.org/) and npm installed, run these commands from a terminal.

```sh
git clone https://github.com/gjmoyer/freecell.git
cd freecell
npm ci
npm run dev
```

Open the local URL printed by Vite.

## Build and test

Run `npm run build` to type-check the TypeScript source and build the game. Open **`dist/FreeCell.html`** directly in a browser to play offline. You can copy that single file to another computer. To host the web version, serve the contents of `dist/` from a static web server.

```sh
npm test
npm run test:browser
```

The first command checks the game rules and follows hints through every rated deal with automatic foundation moves both on and off. The browser tests use Playwright with Google Chrome installed and run against the standalone file, so build it first.

## License

[MIT](LICENSE) © 2026 Greg Moyer
