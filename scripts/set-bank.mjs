import "dotenv/config";
import { run, getSettings } from "../lib/db.js";

const values = {
  bank_name: "Худалдаа хөгжлийн банк",
  bank_account: "MN710004000800001234",
  bank_holder: "KUNI.LOVERS",
  bank_note: "Гүйлгээний утганд захиалгын дугаараа бичнэ үү.",
  delivery_note: "Хүргэлт 24–72 цагийн дотор. Захиалгаар 9 хоногт ирнэ."
};

for (const [key, value] of Object.entries(values)) {
  await run(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    [key, value]
  );
}

const settings = await getSettings();
console.log("bank =", settings.bank_name);
console.log("account =", settings.bank_account);
console.log("delivery =", settings.delivery_note);
