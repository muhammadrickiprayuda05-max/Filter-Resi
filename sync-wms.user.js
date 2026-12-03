// ==UserScript==
// @name         Auto Sync Scanner V10 ke QianYi Weigh & Ship (ZERO-DELAY V4.0)
// @namespace    http://tampermonkey.net
// @version      4.0
// @description  Sinkronisasi real-time event-driven (PC Lokal & PDA Cloud) anti-delay & anti-tertimpa
// @match        *://*.github.io/*
// @match        *://*.best-inc.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// ==/UserScript==

(function() {
    'use strict';

    const currentUrl = window.location.href;

    // =========================================================================
    // BAGIAN 1: PENGIRIM REAL-TIME DI HALAMAN SCANNER FILTER V10 (GITHUB.IO)
    // =========================================================================
    if (currentUrl.includes('github.io')) {
        const sudahDikirim = new Set();
        let inisialisasiSelesai = false;
        let counterUnik = 0;

        const v10Badge = document.createElement('div');
        v10Badge.style.cssText = 'position:fixed;bottom:15px;right:15px;background:#16a34a;color:#fff;padding:8px 14px;border-radius:6px;font-size:13px;font-weight:bold;z-index:99999;box-shadow:0 2px 8px rgba(0,0,0,0.3);font-family:sans-serif;';
        v10Badge.innerText = '⚡ Sync V4.0 Zero-Delay Siap';
        document.body.appendChild(v10Badge);

        const dorongResiKeWMS = (noResi, keyUnik) => {
            counterUnik++;
            // Kirim event instan langsung ke listener di tab WMS (< 1 ms)
            GM_setValue('wms_instant_trigger', {
                seq: counterUnik,
                id: keyUnik,
                resi: noResi,
                time: Date.now()
            });

            v10Badge.style.background = '#2563eb';
            v10Badge.innerText = '⚡ Terkirim Instan: ' + noResi;
        };

        const pindaiTabelScan = () => {
            const rows = Array.from(document.querySelectorAll('table tbody tr'));
            if (rows.length === 0) return;

            // Balik urutan agar baris paling bawah (terlama yang baru masuk) diproses lebih dulu
            const barisUrut = rows.reverse();

            for (const row of barisUrut) {
                const cells = row.querySelectorAll('td');
                if (cells.length < 3) continue;

                const waktu = cells[0].innerText.trim();
                const noResi = cells[1].innerText.trim().replace(/\s+/g, '');
                const status = cells[2].innerText.trim().toUpperCase();

                if (!noResi || noResi.length < 6) continue;

                // Kunci unik berdasarkan nomor resi agar resi yang sama tidak terkirim dua kali
                if (sudahDikirim.has(noResi)) continue;
                sudahDikirim.add(noResi);

                // Abaikan riwayat lama yang sudah tampil sebelum halaman dibuka/di-refresh
                if (!inisialisasiSelesai) continue;

                if (status.includes('CANCEL') || status.includes('DOUBLE') || status.includes('DUPLIKAT')) {
                    v10Badge.style.background = '#dc2626';
                    v10Badge.innerText = '⛔ Diblokir (' + status + '): ' + noResi;
                    continue;
                }

                if (status.includes('VALID') || status.includes('OK')) {
                    dorongResiKeWMS(noResi, waktu + '_' + noResi);
                }
            }
        };

        // Inisialisasi awal & pasang pemantau perubahan DOM seketika (tanpa delay)
        const mulaiPemantauTabel = () => {
            const tbody = document.querySelector('table tbody');
            if (!tbody) {
                setTimeout(mulaiPemantauTabel, 200);
                return;
            }

            // Catat semua data lama yang sudah ada di layar saat pertama kali dibuka
            pindaiTabelScan();
            inisialisasiSelesai = true;

            // Dengarkan setiap baris baru yang muncul (baik dari scan PC maupun Cloud Sync PDA)
            const observer = new MutationObserver(() => {
                pindaiTabelScan();
            });
            observer.observe(tbody, { childList: true, subtree: true, characterData: true });
        };

        mulaiPemantauTabel();
    }

    // =========================================================================
    // BAGIAN 2: PENERIMA & EKSEKUTOR INSTAN DI QIANYI WMS (BEST-INC.COM)
    // =========================================================================
    if (currentUrl.includes('best-inc.com')) {
        const antreanLokalWMS = [];
        const sudahMasukWMS = new Set();
        let sedangInput = false;

        const wmsBadge = document.createElement('div');
        wmsBadge.style.cssText = 'position:fixed;bottom:15px;right:15px;background:#16a34a;color:#fff;padding:8px 14px;border-radius:6px;font-size:13px;font-weight:bold;z-index:99999;box-shadow:0 2px 8px rgba(0,0,0,0.3);font-family:sans-serif;';
        wmsBadge.innerText = '⚡ WMS V4.0 Zero-Delay Aktif';
        document.body.appendChild(wmsBadge);

        let cachedInput = null;
        const getTargetInput = () => {
            if (cachedInput && document.body.contains(cachedInput) && !cachedInput.disabled && cachedInput.offsetParent !== null) {
                return cachedInput;
            }
            const inputs = Array.from(document.querySelectorAll('input'));
            cachedInput = inputs.find(inp =>
                !inp.disabled &&
                !inp.readOnly &&
                inp.offsetParent !== null &&
                inp.offsetWidth > 200 &&
                inp.value !== 'SHIPPING01' &&
                !inp.value.startsWith('LOAD')
            );
            return cachedInput;
        };

        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        const enterOpts = { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true };

        const prosesAntreanBerikutnya = () => {
            if (sedangInput || antreanLokalWMS.length === 0) return;

            const targetInput = getTargetInput();
            if (!targetInput) {
                wmsBadge.style.background = '#dc2626';
                wmsBadge.innerText = '❌ Kotak Tracking# tidak ditemukan!';
                setTimeout(prosesAntreanBerikutnya, 150);
                return;
            }

            // Pastikan kotak input sudah kosong sebelum menembakkan resi berikutnya
            if (targetInput.value.trim() !== '') {
                setTimeout(prosesAntreanBerikutnya, 20);
                return;
            }

            sedangInput = true;
            const item = antreanLokalWMS.shift();

            targetInput.focus();
            nativeSetter.call(targetInput, item.resi);
            targetInput.dispatchEvent(new Event('input', { bubbles: true }));
            targetInput.dispatchEvent(new Event('change', { bubbles: true }));

            targetInput.dispatchEvent(new KeyboardEvent('keydown', enterOpts));
            targetInput.dispatchEvent(new KeyboardEvent('keypress', enterOpts));
            targetInput.dispatchEvent(new KeyboardEvent('keyup', enterOpts));

            const sisa = antreanLokalWMS.length;
            wmsBadge.style.background = '#16a34a';
            wmsBadge.innerText = sisa > 0
                ? `✅ Masuk: ${item.resi} (Antrean: ${sisa})`
                : `✅ Masuk WMS: ${item.resi}`;

            // Smart Watcher: Pantau setiap 15ms kapan kotak dikosongkan oleh WMS (maksimal 250ms)
            let cekCount = 0;
            const watcher = setInterval(() => {
                cekCount++;
                // Begitu WMS mengosongkan kotak (tanda resi diterima sistem), langsung lanjut tanpa tunggu lama
                if (targetInput.value.trim() === '' || cekCount >= 16) {
                    clearInterval(watcher);
                    sedangInput = false;
                    if (antreanLokalWMS.length > 0) {
                        prosesAntreanBerikutnya();
                    }
                }
            }, 15);
        };

        // DENGARKAN EVENT INSTAN DARI TAB GITHUB (< 1 MILIDETIK TANPA POLLING)
        GM_addValueChangeListener('wms_instant_trigger', (name, oldVal, newVal, remote) => {
            if (!newVal || !newVal.resi) return;

            // Cegah duplikasi jika resi yang sama masuk dua kali
            if (sudahMasukWMS.has(newVal.resi)) return;
            sudahMasukWMS.add(newVal.resi);

            antreanLokalWMS.push(newVal);
            prosesAntreanBerikutnya();
        });
    }
})();
