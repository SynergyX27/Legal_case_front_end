# RELMM Connect web release — 2026-12-31
Source: user's uploaded morning backup front end(1).zip. Full source with Connect integrated into existing Communications page and permissions. Previous office, property and direct inboxes remain available. Existing app and all previous routes preserved.

Install alongside matching backend: retain your local .git, private environment settings and deployment configuration, copy the source over the existing project, run npm ci, npm run typecheck and npm run build. Push the source files only (not this ZIP). Deploy on Render after backend migration. Owner > Communications > Connect > Communication boards > New board; choose staff, crew, direction and save. Test selected announcements, private chat isolation, clients, and reporting.

Full TypeScript check and Vite production build passed against installed dependencies matching the package lock. Build produced existing large-chunk warnings, not failures. Production API/device testing remains pending. Private local .env.env is intentionally omitted; keep your own existing copy/configuration. node_modules, generated dist and repository histories are excluded. Connect threads now use the existing attachment composer with file, photo-library and camera buttons.

## Attachment update
Deploy matching backend with migration 062 first. Up to 10 files per send, each at most 10 MB, using the existing allowed image, PDF, DOCX, XLSX, TXT and CSV formats. Image previews and file downloads use authenticated endpoints. Camera access uses browser getUserMedia (HTTPS and permission required); a compatible file/camera picker is offered if webcam access is unavailable. Status announcements remain text-only. No real webcam or production Dropbox test performed.
