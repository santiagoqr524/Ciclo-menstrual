# Especificación de Seguridad Firestore — Lúmina Ciclo

## 1. Invariantes de Datos
1. Toda la información de salud menstrual (`users/{userId}`, `dailyLogs`, `aiReports`) pertenece estrictamente a la usuaria autenticada y verificada (`request.auth.uid == userId && request.auth.token.email_verified == true`).
2. Un registro diario (`dailyLogs/{logId}`) o reporte clínico (`aiReports/{reportId}`) no puede crearse sin que exista el documento padre `users/{userId}` cuyo campo `userId` coincida con `request.auth.uid`.
3. El identificador `logId` debe coincidir exactamente con `date` (`YYYY-MM-DD`) y no puede modificarse tras la creación.
4. Las listas `moodWords` (máx. 5) y `symptoms` (máx. 8) solo aceptan valores predeterminados de listas permitidas (sin inyección arbitraria de texto ni emojis).
5. Todos los timestamps (`createdAt`, `updatedAt`) deben igualar `request.time` del servidor y `createdAt` es inmutable.

## 2. Payloads Adversarios ("Dirty Dozen")
1. **Suplantación de usuario en `users`**: crear `/users/other-uid` con `userId: request.auth.uid` -> `PERMISSION_DENIED`.
2. **Inyección de campo fantasma (`isAdmin: true`)**: crear `/users/{uid}` con clave extra `isAdmin` -> `PERMISSION_DENIED`.
3. **Longitud de ciclo fuera de rango**: `cycleLengthDays: 120` o `5` -> `PERMISSION_DENIED`.
4. **Timestamp falsificado**: `createdAt: "2020-01-01T00:00:00Z"` distinto a `request.time` -> `PERMISSION_DENIED`.
5. **Correo no verificado**: escritura con `request.auth.token.email_verified == false` -> `PERMISSION_DENIED`.
6. **Registro diario huérfano**: crear `dailyLogs/2026-12-10` cuando no existe `/users/{uid}` -> `PERMISSION_DENIED`.
7. **Desajuste `logId` vs `date`**: crear `dailyLogs/2026-12-10` con `date: "2026-12-11"` -> `PERMISSION_DENIED`.
8. **Palabra de ánimo fuera de catálogo**: `moodWords: ["<script>alert(1)</script>"]` -> `PERMISSION_DENIED`.
9. **Desbordamiento de arreglo**: `symptoms` con 25 elementos -> `PERMISSION_DENIED`.
10. **Nota de tamaño excesivo**: `note` de 5,000 caracteres -> `PERMISSION_DENIED`.
11. **Mutación de campo inmutable**: `update` intentando cambiar `userId`, `date` o `createdAt` -> `PERMISSION_DENIED`.
12. **Lectura cruzada / listado sin filtro**: `list` o `get` sobre `/users/{otherUid}/dailyLogs` -> `PERMISSION_DENIED`.
