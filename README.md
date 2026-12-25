# ปั่นดี — ระบบเช่าจักรยานมหาวิทยาลัย

เว็บนี้มี 2 บทบาท:

- **ลูกค้า:** สมัครบัญชี, เข้าสู่ระบบ, ดูจักรยานว่าง, สร้างรายการเช่า และดูรายการเช่าของตัวเอง
- **ผู้ดูแล:** จัดการจักรยาน ลูกค้า สถานี รับคืนจักรยาน และบันทึกการชำระเงิน

ข้อมูลหลักและ PHP session เก็บใน MySQL ส่วนรหัสผ่านเก็บเป็น hash ไม่เก็บเป็นข้อความปกติ

การกดคืนรถและชำระเงินจากหน้าลูกค้าเป็น **โหมดจำลองสำหรับสาธิต** ระบบจะบันทึกการคืนและยอดชำระลงฐานข้อมูล แต่ไม่ได้ตัดเงินจริงหรือเชื่อมธนาคาร/payment gateway

## ต้องเตรียมอะไรบ้าง

- PHP 8.3 ขึ้นไป พร้อม PDO MySQL (XAMPP รุ่นปัจจุบันมีให้)
- MySQL
- บัญชี GitHub และ Vercel สำหรับเผยแพร่เว็บ
- ฐานข้อมูล MySQL ที่เปิดให้เซิร์ฟเวอร์ Vercel เชื่อมต่อได้ หาก Deploy แบบสาธารณะ

## A. ทดลองเว็บในเครื่องด้วย XAMPP

1. ติดตั้ง XAMPP แล้วเปิด **XAMPP Control Panel** กด **Start** ที่ Apache และ MySQL
2. เปิด `http://localhost/phpmyadmin`
3. สร้างฐานข้อมูลชื่อ `campus_bike` โดยเลือก collation `utf8mb4_unicode_ci`
4. เลือกฐานข้อมูล `campus_bike` แล้ว Import ไฟล์ `schema.sql`
5. เปิด PowerShell ในโฟลเดอร์โครงงาน แล้วสร้างบัญชีผู้ดูแล:

   ```powershell
   C:\xampp\php\php.exe .\create_admin.php
   ```

   กรอกอีเมลและรหัสผ่านเมื่อระบบถาม รหัสผ่านผู้ดูแลต้องยาวอย่างน้อย 12 ตัวอักษร

6. วางโฟลเดอร์โครงงานไว้ที่ `C:\xampp\htdocs\web201` แล้วเปิด `http://localhost/web201/`
7. เข้าสู่ระบบด้วยบัญชีผู้ดูแลที่สร้างไว้ หรือเลือก **สมัครสมาชิก** เพื่อสร้างบัญชีลูกค้า
   - บัญชีที่สมัครจากหน้าเว็บจะได้รับบทบาท **ลูกค้า** อัตโนมัติ และไปยังหน้าจองจักรยาน
   - บัญชีผู้ดูแลสร้างผ่าน `create_admin.php` เท่านั้น ไม่มีปุ่มสมัครเป็นผู้ดูแลบนหน้าเว็บ
   - หากกำลังอยู่ในหน้าแอดมิน ให้กด **ไปหน้าสมัครลูกค้า** บริเวณล่างของแถบเมนู ระบบจะออกจากบัญชีผู้ดูแลและเปิดแบบฟอร์มสมัครลูกค้า
   - รายชื่อลูกค้าตัวอย่างที่แสดงในแอดมินยังไม่ใช่บัญชีเข้าสู่ระบบ ลูกค้าสมัครด้วยอีเมลเดียวกับรายการเดิมเพื่อเชื่อมบัญชีได้

ค่าฐานข้อมูลเริ่มต้นใน `config.php` คือ `127.0.0.1:3306`, ฐานข้อมูล `campus_bike`, ผู้ใช้ `root` และรหัสผ่านว่าง ใช้เพื่อทดลอง XAMPP ในเครื่องเท่านั้น **ห้ามใช้ค่า root ว่างกับเว็บสาธารณะ**

> เปิดเว็บผ่าน URL เช่น `http://localhost/web201/` ไม่ใช่ดับเบิลคลิก `index.html` หรือ `index.php` เพราะการเปิดไฟล์ตรง ๆ จะไม่รัน PHP และเชื่อม API/ฐานข้อมูลไม่ได้

## B. เตรียมฐานข้อมูลสำหรับเว็บสาธารณะ

1. สมัครใช้ผู้ให้บริการ MySQL ที่ให้เชื่อมต่อจากเครือข่ายภายนอกได้
2. สร้างฐานข้อมูลและผู้ใช้เฉพาะสำหรับแอป ไม่ใช้ `root` และตั้งรหัสผ่านที่คาดเดายาก
3. บันทึกค่าการเชื่อมต่อจากหน้า Dashboard ของผู้ให้บริการ:
   - `DB_HOST` — hostname ของ MySQL
   - `DB_PORT` — port ของ MySQL (ส่วนใหญ่มักเป็น `3306`)
   - `DB_NAME` — ชื่อฐานข้อมูล
   - `DB_USER` — ผู้ใช้ฐานข้อมูล
   - `DB_PASSWORD` — รหัสผ่านฐานข้อมูล
4. Import `schema.sql` เข้า **ฐานข้อมูลที่สร้างไว้แล้ว** ไฟล์นี้สร้างตาราง แต่ไม่ได้สร้างฐานข้อมูลให้อัตโนมัติ
5. ตรวจว่าผู้ให้บริการอนุญาตให้ Vercel เชื่อมต่อได้ ถ้ามี IP allowlist ต้องตั้งค่าให้รองรับ outbound connection ของ Vercel
6. ถ้าผู้ให้บริการกำหนด CA certificate สำหรับ TLS ให้นำไฟล์ CA ที่ได้รับมาไว้ใน image แล้วกำหนด `DB_SSL_CA` เป็น path ของไฟล์นั้น (ตัวอย่าง `/var/www/html/db-ca.pem`) ระบบจะตรวจสอบ certificate ของฐานข้อมูล

ตาราง `app_sessions` ใช้เก็บ session ร่วมกันระหว่าง instance ของเว็บ ส่วน `login_attempts` ใช้จำกัดการลองเข้าสู่ระบบผิดซ้ำ ๆ

## C. สร้างบัญชีผู้ดูแลสำหรับฐานข้อมูล Production

สร้างบัญชีผู้ดูแล **หลังจาก Import `schema.sql` แล้ว** โดยรัน CLI จากเครื่องที่มี XAMPP/PHP และตั้ง environment variables ให้ชี้ไปยัง MySQL Production:

```powershell
Set-Location "C:\path\to\web201"
$env:DB_HOST = "ค่าจากผู้ให้บริการ"
$env:DB_PORT = "3306"
$env:DB_NAME = "ชื่อฐานข้อมูล"
$env:DB_USER = "ผู้ใช้ฐานข้อมูล"
$secureDbPassword = Read-Host "MySQL password" -AsSecureString
$env:DB_PASSWORD = (New-Object System.Net.NetworkCredential("", $secureDbPassword)).Password
$env:ADMIN_EMAIL = Read-Host "Admin email"
$secureAdminPassword = Read-Host "Admin password (12+ characters)" -AsSecureString
$env:ADMIN_PASSWORD = (New-Object System.Net.NetworkCredential("", $secureAdminPassword)).Password

C:\xampp\php\php.exe .\create_admin.php
```

จากนั้นล้างค่าตัวแปรและรหัสผ่านชั่วคราวออกจาก PowerShell:

```powershell
Remove-Item Env:DB_HOST,Env:DB_PORT,Env:DB_NAME,Env:DB_USER,Env:DB_PASSWORD,Env:ADMIN_EMAIL,Env:ADMIN_PASSWORD
Remove-Variable secureDbPassword,secureAdminPassword
```

เปลี่ยน `C:\path\to\web201` ให้เป็นตำแหน่งโฟลเดอร์จริงของคุณ ตัวอย่างเช่น `C:\Users\ชื่อผู้ใช้\OneDrive\เดสก์ท็อป\web201` เก็บรหัสผ่านผู้ดูแลไว้ในที่ปลอดภัยและอย่าส่งผ่าน GitHub

## D. อัปโหลดโครงงานขึ้น GitHub

สร้าง repository บน GitHub ก่อน แนะนำให้ตั้งเป็น **Private** แล้วเชื่อมกับ Vercel ด้วยบัญชี GitHub จากนั้นเปิด PowerShell ในโฟลเดอร์โปรเจกต์และรัน:

```powershell
git init
git add .
git commit -m "Prepare campus bike rental deployment"
git branch -M main
git remote add origin https://github.com/ชื่อบัญชี/ชื่อ-repository.git
git push -u origin main
```

แทน `ชื่อบัญชี/ชื่อ-repository` ด้วยค่าจริง หาก Git แจ้งว่า repository ถูก initialize แล้ว ให้ข้าม `git init`; หากตั้ง remote ไว้แล้ว ให้ข้าม `git remote add origin` ตรวจให้แน่ใจว่าไม่มีรหัสผ่านฐานข้อมูลหรือไฟล์ `.env` ถูก commit (`.gitignore` และ `.dockerignore` กันไฟล์ `.env` ไว้แล้ว)

## E. Deploy บน Vercel

โครงงานใช้ PHP + Apache จึงเตรียม [Dockerfile](./Dockerfile) สำหรับ **Vercel Container Runtime** ซึ่งปัจจุบันยังเป็น Beta:

1. เข้า Vercel แล้วเลือก **Add New → Project**
2. เลือก **Import** GitHub repository ที่เพิ่ง push
3. ตั้ง **Framework Preset** เป็น **Container** ถ้า Vercel ไม่ตรวจพบ `Dockerfile` อัตโนมัติ
4. ตั้ง **Root Directory** เป็นโฟลเดอร์ที่มี `Dockerfile` (กรณีนี้คือ root ของ repository)
5. เพิ่ม Environment Variables เหล่านี้ใน **Project Settings → Environment Variables**:

   | ชื่อตัวแปร | ค่า |
   | --- | --- |
   | `DB_HOST` | hostname MySQL Production |
   | `DB_PORT` | port MySQL เช่น `3306` |
   | `DB_NAME` | ชื่อฐานข้อมูล |
   | `DB_USER` | ผู้ใช้ฐานข้อมูลของแอป |
   | `DB_PASSWORD` | รหัสผ่านผู้ใช้ฐานข้อมูล |
   | `DB_SSL_CA` | (ถ้าผู้ให้บริการกำหนด) path ของ CA certificate ภายใน image |

   เลือก Environment เป็น **Production** อย่างน้อย ถ้าจะใช้ Preview Deployments ด้วย ให้ตั้งค่าฐานข้อมูลของ Preview แยกหรือกำหนดอย่างระมัดระวัง

6. กด **Deploy** แล้วรอจน Build และ Deployment สำเร็จ
7. ถ้าแก้ Environment Variables หลัง Deploy ให้สั่ง Deploy ใหม่เพื่อให้ค่ามีผล

ไม่ต้องใส่ค่า secret ใน `Dockerfile`, `README.md` หรือ source code และไม่ต้องสร้าง `.env` แล้ว push ขึ้น GitHub

## F. ทดสอบและส่งลิงก์ให้อาจารย์

1. เปิด **Production URL** ที่ Vercel แสดงให้ (รูปแบบ `https://ชื่อโปรเจกต์.vercel.app`) จากหน้าต่าง Incognito/Private เพื่อทดสอบแบบผู้ใช้ใหม่
2. สมัครบัญชีลูกค้าด้วยชื่อ เบอร์โทร อีเมล และรหัสผ่านอย่างน้อย 10 ตัวอักษร
3. เข้าระบบ เลือกจักรยานที่พร้อมให้เช่า เลือกสถานีและระยะเวลา แล้วสร้างรายการเช่า
   - หน้ารายการเช่าจะแสดงเวลานับถอยหลัง และเมื่อกดคืนรถ/ชำระ ระบบจะจำลองการรับชำระโดยไม่ตัดเงินจริง
4. ทดสอบผู้ดูแลโดยกลับไปหน้า URL เดิมและเข้าสู่ระบบด้วยบัญชีที่สร้างในหัวข้อ C
5. ตรวจว่ารายการเช่าของลูกค้าปรากฏในหน้าผู้ดูแล และหลังรับคืน/ชำระเงิน สถานะกับตำแหน่งจักรยานอัปเดตถูกต้อง
6. ส่ง Production URL ให้อาจารย์ อาจารย์สมัครบัญชีลูกค้าจากหน้าเว็บได้เอง ไม่จำเป็นต้องส่งรหัสผู้ดูแล
7. ตรวจว่าไม่มี Deployment Protection/Password Protection ที่จะบังคับให้อาจารย์ต้องล็อกอิน Vercel ก่อนเข้าหน้าเว็บ

ระบบยังไม่ได้ยืนยันอีเมลหรือจำกัดโดเมนมหาวิทยาลัย ดังนั้นผู้ที่มีลิงก์สามารถสมัครได้ทั่วไป หากใช้ข้อมูลจริง ควรเพิ่มการยืนยันตัวตนของมหาวิทยาลัยก่อนเปิดรับผู้ใช้

## แก้ปัญหาเบื้องต้น

- **เปิด URL แล้วเห็น PHP เป็นข้อความหรือหน้าไม่ทำงาน:** ต้องใช้ XAMPP หรือ Vercel Container Deployment ไม่ใช่เปิดไฟล์ด้วย `file:///`
- **หน้าเว็บขึ้นข้อผิดพลาดเชื่อมฐานข้อมูล:** ตรวจ `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, ตรวจว่า import `schema.sql` แล้ว และตรวจ firewall/IP allowlist ของ MySQL
- **สมัคร/ล็อกอินไม่ได้:** ตรวจว่าตาราง `users`, `customers`, `app_sessions` และ `login_attempts` มีอยู่ในฐานข้อมูลเดียวกัน
- **ล็อกอินผิดหลายครั้ง:** ระบบล็อกการลองชั่วคราว 15 นาที
- **หน้าเว็บไม่อัปเดตหลังแก้โค้ด:** push commit ใหม่ไป GitHub แล้วตรวจ Deployment ล่าสุดใน Vercel
- **อาจารย์เห็นหน้าป้องกันของ Vercel:** ตรวจ Deployment Protection และส่ง Production URL ไม่ใช่ Preview URL ที่ตั้งป้องกันไว้

ตรวจสอบ Build Logs และ Runtime Logs ใน Vercel Dashboard ได้ หากยังมีปัญหาให้ดูข้อความ error โดยไม่เปิดเผยรหัสผ่านหรือค่า Environment Variables

## เอกสารอ้างอิง

- [Vercel Container Runtime](https://vercel.com/docs/functions/runtimes/container)
- [Deploying Git repositories](https://vercel.com/docs/git)
- [Vercel Environment Variables](https://vercel.com/docs/environment-variables)
