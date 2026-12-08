-- Migración manual (feature 004, data-model): triggers 4 a 7, corte de inasistencias y lotes iniciales.
--> statement-breakpoint
CREATE TRIGGER `receta_no_annul_dispensed`
BEFORE UPDATE ON `receta`
WHEN NEW.annulled_at IS NOT NULL AND EXISTS (SELECT 1 FROM `dispensacion` WHERE receta_id = OLD.id)
BEGIN
	SELECT RAISE(ABORT, 'PRESCRIPTION_DISPENSED');
END;
--> statement-breakpoint
CREATE TRIGGER `movimiento_inventario_no_update`
BEFORE UPDATE ON `movimiento_inventario`
BEGIN
	SELECT RAISE(ABORT, 'movimiento_inventario es de solo inserción');
END;
--> statement-breakpoint
CREATE TRIGGER `movimiento_inventario_no_delete`
BEFORE DELETE ON `movimiento_inventario`
BEGIN
	SELECT RAISE(ABORT, 'movimiento_inventario es de solo inserción');
END;
--> statement-breakpoint
CREATE TRIGGER `dispensacion_no_update`
BEFORE UPDATE ON `dispensacion`
BEGIN
	SELECT RAISE(ABORT, 'dispensacion es de solo inserción');
END;
--> statement-breakpoint
CREATE TRIGGER `dispensacion_no_delete`
BEFORE DELETE ON `dispensacion`
BEGIN
	SELECT RAISE(ABORT, 'dispensacion es de solo inserción');
END;
--> statement-breakpoint
CREATE TRIGGER `penalidad_no_delete`
BEFORE DELETE ON `penalidad`
BEGIN
	SELECT RAISE(ABORT, 'penalidad no se elimina');
END;
--> statement-breakpoint
CREATE TRIGGER `inasistencia_no_delete`
BEFORE DELETE ON `inasistencia`
BEGIN
	SELECT RAISE(ABORT, 'inasistencia no se elimina');
END;
--> statement-breakpoint
-- Los tres campos de revocación van juntos y son obligatorios si está revocada (sin CHECK para no recrear la tabla).
CREATE TRIGGER `penalidad_revocation_insert`
BEFORE INSERT ON `penalidad`
WHEN NOT (
	(NEW.status <> 'revoked' AND NEW.revoked_at IS NULL AND NEW.revoked_by IS NULL AND NEW.revoke_reason IS NULL)
	OR (NEW.revoked_at IS NOT NULL AND NEW.revoked_by IS NOT NULL AND coalesce(length(NEW.revoke_reason) BETWEEN 10 AND 500, 0))
)
BEGIN
	SELECT RAISE(ABORT, 'datos de revocación incompletos');
END;
--> statement-breakpoint
CREATE TRIGGER `penalidad_revocation_update`
BEFORE UPDATE ON `penalidad`
WHEN NOT (
	(NEW.status <> 'revoked' AND NEW.revoked_at IS NULL AND NEW.revoked_by IS NULL AND NEW.revoke_reason IS NULL)
	OR (NEW.revoked_at IS NOT NULL AND NEW.revoked_by IS NOT NULL AND coalesce(length(NEW.revoke_reason) BETWEEN 10 AND 500, 0))
)
BEGIN
	SELECT RAISE(ABORT, 'datos de revocación incompletos');
END;
--> statement-breakpoint
-- [carga] Solo generan inasistencia las citas que empiezan desde la instalación (FR-001).
INSERT OR IGNORE INTO `control_inasistencia` (id, enabled_at) VALUES (1, unixepoch() * 1000);
--> statement-breakpoint
-- [carga] Las existencias actuales pasan a ser un lote inicial (FR-016).
INSERT OR IGNORE INTO `lote_medicamento` (id, medicamento_id, number, quantity, expires_at, created_at)
SELECT 'lot-ini-' || id, id, lot, stock, expires_at, unixepoch() * 1000 FROM `medicamento` WHERE stock > 0;
--> statement-breakpoint
-- [carga] Su ingreso en el kardex, sin autor.
INSERT OR IGNORE INTO `movimiento_inventario` (id, medicamento_id, lote_id, type, quantity, balance, created_at)
SELECT 'mov-ini-' || medicamento_id, medicamento_id, id, 'in', quantity, quantity, created_at
FROM `lote_medicamento` WHERE id LIKE 'lot-ini-%' AND quantity > 0;
