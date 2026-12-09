-- Rewrites every existing uuid primary key as a UUID v7, keeping each row's place in time
-- (the v7 timestamp is taken from created_at when the table has one). Foreign keys are made
-- ON UPDATE CASCADE for the rewrite and restored exactly as they were afterwards. The whole
-- migration runs in drizzle's migration transaction, so it applies completely or not at all.
DO $$
DECLARE
  fk record;
  pk record;
  has_created_at boolean;
BEGIN
  -- 1. Remember every foreign key, then recreate it with ON UPDATE CASCADE.
  CREATE TEMP TABLE _fk_defs ON COMMIT DROP AS
  SELECT c.conrelid::regclass AS tbl, c.conname, pg_get_constraintdef(c.oid) AS def
  FROM pg_constraint c
  JOIN pg_namespace n ON n.oid = c.connamespace
  WHERE c.contype = 'f' AND n.nspname = 'public';

  FOR fk IN SELECT * FROM _fk_defs LOOP
    IF fk.def ~* '(ON UPDATE|DEFERRABLE|NOT VALID)' THEN
      RAISE EXCEPTION 'Unexpected foreign key definition on %: %', fk.tbl, fk.def;
    END IF;
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.tbl, fk.conname);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s ON UPDATE CASCADE', fk.tbl, fk.conname, fk.def);
  END LOOP;

  -- 2. New id for every row of every table whose primary key is a single uuid "id" column.
  CREATE TEMP TABLE _id_map (tbl regclass, old_id uuid PRIMARY KEY, new_id uuid UNIQUE) ON COMMIT DROP;

  FOR pk IN
    SELECT c.conrelid::regclass AS tbl
    FROM pg_constraint c
    JOIN pg_namespace n ON n.oid = c.connamespace
    JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
    WHERE c.contype = 'p' AND n.nspname = 'public'
      AND array_length(c.conkey, 1) = 1
      AND a.attname = 'id' AND a.atttypid = 'uuid'::regtype
  LOOP
    SELECT EXISTS (
      SELECT 1 FROM pg_attribute
      WHERE attrelid = pk.tbl AND attname = 'created_at' AND NOT attisdropped
    ) INTO has_created_at;

    IF has_created_at THEN
      EXECUTE format(
        'INSERT INTO _id_map SELECT %L::regclass, id, uuidv7(created_at - clock_timestamp()) FROM %s',
        pk.tbl, pk.tbl);
    ELSE
      EXECUTE format('INSERT INTO _id_map SELECT %L::regclass, id, uuidv7() FROM %s', pk.tbl, pk.tbl);
    END IF;

    -- The cascading foreign keys carry the new id into every referencing column.
    EXECUTE format(
      'UPDATE %s t SET id = m.new_id FROM _id_map m WHERE m.tbl = %L::regclass AND m.old_id = t.id',
      pk.tbl, pk.tbl);
  END LOOP;

  -- 3. References kept without a foreign key: inventory movements point at receipts/transfers.
  UPDATE inventory_movements t SET reference_id = m.new_id
  FROM _id_map m WHERE m.old_id = t.reference_id;

  -- 4. Record numbers drop their prefixes (REQ-, SHP-, REC-, INC-, TRF-) and become 8-character
  --    codes like article codes: the last 8 hex digits of the record's new id. Each column has a
  --    unique index, so a clash would abort (and roll back) the whole migration.
  UPDATE replenishment_requests SET request_number = upper(right(replace(id::text, '-', ''), 8));
  UPDATE shipments SET shipment_number = upper(right(replace(id::text, '-', ''), 8));
  UPDATE receipts SET receipt_number = upper(right(replace(id::text, '-', ''), 8));
  UPDATE incidents SET incident_number = upper(right(replace(id::text, '-', ''), 8));
  UPDATE branch_transfers SET transfer_number = upper(right(replace(id::text, '-', ''), 8));
  UPDATE purchase_orders SET order_number = upper(right(replace(id::text, '-', ''), 8));

  -- 5. Put every foreign key back exactly as it was.
  FOR fk IN SELECT * FROM _fk_defs LOOP
    EXECUTE format('ALTER TABLE %s DROP CONSTRAINT %I', fk.tbl, fk.conname);
    EXECUTE format('ALTER TABLE %s ADD CONSTRAINT %I %s', fk.tbl, fk.conname, fk.def);
  END LOOP;

  -- 6. Article codes: give every article without the 8-character code format a new one.
  UPDATE supplies SET sku = upper(right(replace(uuidv7()::text, '-', ''), 8))
  WHERE sku !~ '^[0-9A-F]{8}$';
END $$;
