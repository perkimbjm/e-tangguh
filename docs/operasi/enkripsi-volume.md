# Enkripsi volume data (LUKS)

Prinsip I mewajibkan data pribadi terenkripsi saat tersimpan. Aplikasi sudah mengenkripsi kolom sensitif
(NIK, KK, alamat, kebutuhan khusus) dan berkas impor/arsip dengan AES-256-GCM; enkripsi volume melindungi
**sisanya** (nama, tanggal lahir, log basis data, berkas sementara, cadangan lokal) bila disk dicuri atau
dibuang tanpa dihapus.

Rilis produksi **ditolak** bila `/var/lib/docker` tidak berada di atas dm-crypt: `infra/deploy.sh`
menjalankan `infra/check-volume-encryption.sh`, dan `infra/docker-compose.prod.yml` mewajibkan
`SPM_VOLUME_ENCRYPTION` yang hanya diisi skrip itu.

## Menyiapkan disk data baru (contoh `/dev/sdb`)

Semua isi `/dev/sdb` akan terhapus. Jalankan sebagai root, sebelum Docker dipakai:

```bash
cryptsetup luksFormat --type luks2 /dev/sdb
```

```bash
cryptsetup open /dev/sdb etangguh-data
```

```bash
mkfs.ext4 -L etangguh-data /dev/mapper/etangguh-data
```

Pindahkan data Docker ke disk itu:

```bash
systemctl stop docker docker.socket
```

```bash
mkdir -p /mnt/etangguh-data && mount /dev/mapper/etangguh-data /mnt/etangguh-data && rsync -aHAX /var/lib/docker/ /mnt/etangguh-data/docker/
```

Lalu atur `/etc/docker/daemon.json` berisi `{ "data-root": "/mnt/etangguh-data/docker" }`, tambahkan entri
`/etc/crypttab` (`etangguh-data UUID=<uuid-sdb> none luks`) dan `/etc/fstab`
(`/dev/mapper/etangguh-data /mnt/etangguh-data ext4 defaults,nofail 0 2`), kemudian `systemctl start docker`.
Taruh juga `BACKUP_DIR` cadangan lokal di disk ini.

## Kunci LUKS

- Frasa sandi LUKS minimal 20 karakter acak; simpan di pengelola sandi kantor dan amplop tersegel di brankas.
- Tambahkan slot kunci cadangan: `cryptsetup luksAddKey /dev/sdb`.
- Cadangkan header LUKS ke media luring: `cryptsetup luksHeaderBackup /dev/sdb --header-backup-file header-sdb.img`.
- Dengan `none` di crypttab, frasa sandi diminta saat boot (konsol/KVM penyedia). Membuka otomatis dengan
  berkas kunci di disk yang sama **menghapus manfaat** enkripsi; bila perlu buka otomatis, gunakan TPM2
  (`systemd-cryptenroll --tpm2-device=auto /dev/sdb`) dan pahami bahwa disk yang dicuri bersama servernya
  tetap dapat terbuka.

## Memeriksa

```bash
./infra/check-volume-encryption.sh
```

Lulus: mencetak `luks:<nama-perangkat>` dan kode keluar 0. Gagal: pesan `TIDAK TERENKRIPSI ...` dan kode 1.
Pemeriksaan menelusuri rantai perangkat (`lsblk -s`), sehingga LVM di atas LUKS juga dikenali.

## Batasan

- Pemeriksaan hanya untuk direktori data Docker. Disk sistem operasi (swap, `/tmp`, log sistem) sebaiknya
  juga dienkripsi saat instalasi OS; skrip tidak memeriksanya.
- Enkripsi volume tidak melindungi dari penyerang yang sudah masuk ke server yang sedang menyala.
- Di VPS/cloud, LUKS melindungi dari kebocoran disk di sisi penyedia, tetapi penyedia yang memegang memori
  mesin virtual tetap secara teknis dapat mengakses kunci. Pertimbangkan server milik Pemko bila data sangat sensitif.
- Gerbang ini belum dijalankan di server sungguhan: di sandbox pengembangan pemeriksaan menolak dengan benar
  (`/var/lib/docker` di `/dev/vda` tanpa dm-crypt); jalur "lulus" baru teruji saat server LUKS tersedia.
