# Fern

Тихий VPN-клиент в горах и тумане. Один код для **Windows**, **Linux** и **Android**.
Добавляешь подписку, выбираешь вершину (узел), тянешь ползунок, и туман рассеивается.

Движок: [Mihomo](https://github.com/MetaCubeX/mihomo) (GPL-3.0) как отдельный процесс. Оболочка и интерфейс: Tauri 2 + обычный HTML/CSS/JS.

## Честный статус (v0.1)

Это каркас, который я собрал без возможности скомпилировать его у себя: в среде, где я работал, нет сети и Rust.
Проверено только то, что интерфейс-код выполняется, а конфиги и скрипты синтаксически корректны. Первая сборка на GitHub Actions
почти наверняка потребует пары мелких правок. Присылай мне лог ошибки, поправим.

| | Windows / Linux | Android |
|---|---|---|
| Интерфейс | да | да |
| Подписка, список узлов, пинг | да (через ядро Mihomo) | нет, пока заглушка |
| Туннель (кнопка «подключить») | да, нужны права (см. ниже) | **нет**, нужен собственный VpnService (см. `docs/ROADMAP.md`) |

То есть APK из первого релиза покажет интерфейс, но трафик пока не завернёт.

## Запуск для разработки

Нужно: Node 20+, Rust (rustup), для Linux ещё `webkit2gtk-4.1`, `gtk3`, `libayatana-appindicator`, `librsvg`, `openssl`, `base-devel` (на Arch/CachyOS: `sudo pacman -S --needed webkit2gtk-4.1 gtk3 libayatana-appindicator librsvg openssl base-devel`).

```bash
npm install
npx tauri icon app-icon.png                    # создаёт src-tauri/icons
bash scripts/fetch-core.sh x86_64-unknown-linux-gnu   # скачивает ядро (на Windows: x86_64-pc-windows-msvc)
npm run tauri dev
```

Только интерфейс в браузере, без ядра (с тестовыми данными): `npm run dev`.

## Права на туннель

Туннель (TUN) создаёт ядро `fern-core`, ему нужны права.

* **Linux: .deb / .rpm / пакет для Arch.** Права выдаются автоматически при установке (`setcap`).
* **Linux, режим разработки.** Один раз: `sudo setcap cap_net_admin,cap_net_bind_service,cap_net_raw+ep src-tauri/target/debug/fern-core`.
* **Linux, AppImage.** Права выдать нельзя (файл внутри образа). Используй пакет.
* **Windows.** Запускай Fern «от имени администратора». Библиотека `wintun.dll` кладётся рядом с ядром автоматически.
  Если не заработает, проверь, что `wintun.dll` лежит рядом с `fern-core.exe`.

## Выложить на GitHub: exe, apk, Linux

1. Создай репозиторий `fern` (при создании добавь лицензию **GPL-3.0**: ядро Mihomo под GPL-3.0, поэтому и Fern лучше выпускать под ней).
2. Замени `clovwrxx` на свой ник: `grep -rl clovwrxx . --exclude-dir=node_modules | xargs sed -i 's#clovwrxx#твой_ник#g'`
3. Запушь код.
4. **Ключ для APK** (один раз, храни его в надёжном месте, без него обновления не поставятся поверх):
   ```bash
   keytool -genkeypair -v -keystore fern.jks -alias fern -keyalg RSA -keysize 2048 -validity 10000
   base64 -w0 fern.jks      # результат пойдёт в секрет
   ```
   В репозитории: Settings → Secrets and variables → Actions → New secret:
   `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
   Без секретов APK подпишется одноразовым ключом (годится для проверки).
5. Выпусти версию:
   ```bash
   git tag v0.1.0
   git push origin v0.1.0
   ```
6. Во вкладке Actions дождись workflow **Release**. На странице Releases появится **черновик** с файлами:
   `Fern_0.1.0_x64-setup.exe` (Windows), `.deb`, `.rpm`, `.AppImage` (Linux), `fern-android-arm64.apk`. Проверь и нажми **Publish release**.

Версию меняй в трёх местах: `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`.

## Установка на Linux (после публикации релиза)

```bash
curl -fsSL https://raw.githubusercontent.com/clovwrxx/fern/main/scripts/install.sh | bash
```

Скрипт сам определяет систему:

* **Arch / CachyOS / Manjaro:** собирает пакет `fern-bin` из релиза (`packaging/arch/PKGBUILD`) и ставит через `makepkg -si`, а также выдаёт права ядру. Тот же PKGBUILD можно выложить в AUR как `fern-bin` (замени `sha256sums=('SKIP')` на настоящую сумму).
* **Debian / Ubuntu:** ставит `.deb`. **Fedora:** ставит `.rpm`.

После установки запускай `fern`. На Hyprland приложение запустится как обычное окно (Tauri использует GTK/WebKit; под Wayland работает).

## Как устроено

```
src/            интерфейс: main.js (экраны, ползунок), art.js (горы, туман, цветок рисуются кодом), styles.css
src-tauri/      Rust: запускает ядро, читает узлы и пинг через его локальный API, включает/выключает TUN
scripts/        fetch-core.sh (скачать Mihomo), install.sh (установка на Linux)
packaging/arch  PKGBUILD для Arch/CachyOS/AUR
.github/        release.yml (сборка exe, deb, rpm, AppImage, apk)
docs/ROADMAP.md что дальше
```

Подключение = включение TUN у уже запущенного ядра. Поэтому список узлов и пинг видны до подключения.
Туман на экране зависит от состояния: пока отключён, горы в густом тумане; подключился, и туман редеет.

## Лицензии и ядро

Fern распространяется вместе с Mihomo (GPL-3.0) и на Windows с Wintun (GPLv2/MIT). Сохраняй файлы лицензий и ссылку на исходники ядра в релизах.
Ссылки на подписки хранятся локально в папке данных приложения.
