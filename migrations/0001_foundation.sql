PRAGMA foreign_keys = ON;

CREATE TABLE users (
  id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, verified_at TEXT, created_at TEXT NOT NULL
);
CREATE TABLE workspaces (id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE memberships (
  workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE,
  user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner','member')),
  PRIMARY KEY(workspace_id,user_id)
) WITHOUT ROWID;
CREATE TABLE retailers (id TEXT PRIMARY KEY, name TEXT NOT NULL, country TEXT NOT NULL);
CREATE TABLE orders (
  workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE, id TEXT,
  retailer_id TEXT NOT NULL REFERENCES retailers(id), external_id TEXT NOT NULL,
  ordered_at TEXT NOT NULL, currency TEXT NOT NULL CHECK(currency GLOB '[A-Z][A-Z][A-Z]'),
  total_minor INTEGER NOT NULL CHECK(total_minor >= 0),
  PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,retailer_id,external_id)
) WITHOUT ROWID, STRICT;
CREATE TABLE order_items (
  workspace_id TEXT, id TEXT, order_id TEXT NOT NULL, name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK(quantity > 0), unit_minor INTEGER NOT NULL CHECK(unit_minor >= 0),
  PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,order_id,id),
  FOREIGN KEY(workspace_id,order_id) REFERENCES orders(workspace_id,id) ON DELETE CASCADE
) WITHOUT ROWID, STRICT;
CREATE TABLE shipments (
  workspace_id TEXT, id TEXT, order_id TEXT NOT NULL, carrier TEXT,
  direction TEXT NOT NULL CHECK(direction IN ('incoming','outgoing')),
  PRIMARY KEY(workspace_id,id),
  FOREIGN KEY(workspace_id,order_id) REFERENCES orders(workspace_id,id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE shipment_events (
  workspace_id TEXT, shipment_id TEXT, event_key TEXT, occurred_at TEXT NOT NULL,
  status TEXT NOT NULL, source TEXT NOT NULL, PRIMARY KEY(workspace_id,shipment_id,event_key),
  FOREIGN KEY(workspace_id,shipment_id) REFERENCES shipments(workspace_id,id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE returns (
  workspace_id TEXT, id TEXT, order_id TEXT NOT NULL, status TEXT NOT NULL,
  PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,order_id,id),
  FOREIGN KEY(workspace_id,order_id) REFERENCES orders(workspace_id,id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE return_items (
  workspace_id TEXT, order_id TEXT NOT NULL, return_id TEXT, item_id TEXT, quantity INTEGER NOT NULL CHECK(quantity > 0),
  PRIMARY KEY(workspace_id,return_id,item_id),
  FOREIGN KEY(workspace_id,order_id,return_id) REFERENCES returns(workspace_id,order_id,id) ON DELETE CASCADE,
  FOREIGN KEY(workspace_id,order_id,item_id) REFERENCES order_items(workspace_id,order_id,id) ON DELETE CASCADE
) WITHOUT ROWID, STRICT;
CREATE TABLE refunds (
  workspace_id TEXT, id TEXT, order_id TEXT NOT NULL, return_id TEXT,
  currency TEXT NOT NULL CHECK(currency GLOB '[A-Z][A-Z][A-Z]'), method TEXT NOT NULL,
  expected_minor INTEGER NOT NULL CHECK(expected_minor >= 0),
  issued_minor INTEGER NOT NULL CHECK(issued_minor >= 0),
  PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,id,currency,method),
  FOREIGN KEY(workspace_id,order_id) REFERENCES orders(workspace_id,id) ON DELETE CASCADE,
  FOREIGN KEY(workspace_id,order_id,return_id) REFERENCES returns(workspace_id,order_id,id) ON DELETE CASCADE
) WITHOUT ROWID, STRICT;
CREATE TABLE transactions (
  workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE, id TEXT,
  source TEXT NOT NULL, external_id TEXT NOT NULL, booked_at TEXT NOT NULL,
  currency TEXT NOT NULL CHECK(currency GLOB '[A-Z][A-Z][A-Z]'), method TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,source,external_id), UNIQUE(workspace_id,id,currency,method)
) WITHOUT ROWID, STRICT;
CREATE TABLE refund_allocations (
  workspace_id TEXT, refund_id TEXT, transaction_id TEXT, currency TEXT NOT NULL, method TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK(amount_minor > 0),
  PRIMARY KEY(workspace_id,refund_id,transaction_id),
  FOREIGN KEY(workspace_id,refund_id,currency,method) REFERENCES refunds(workspace_id,id,currency,method) ON DELETE CASCADE,
  FOREIGN KEY(workspace_id,transaction_id,currency,method) REFERENCES transactions(workspace_id,id,currency,method) ON DELETE CASCADE
) WITHOUT ROWID, STRICT;
CREATE TABLE connections (
  workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE, id TEXT,
  provider TEXT NOT NULL, encrypted_token_ref TEXT, cursor TEXT, status TEXT NOT NULL,
  PRIMARY KEY(workspace_id,id)
) WITHOUT ROWID;
CREATE TABLE messages (
  workspace_id TEXT, connection_id TEXT, provider_id TEXT,
  fingerprint TEXT NOT NULL, received_at TEXT NOT NULL, retention_until TEXT NOT NULL, authentication_json TEXT,
  PRIMARY KEY(workspace_id,connection_id,provider_id), UNIQUE(workspace_id,fingerprint),
  FOREIGN KEY(workspace_id,connection_id) REFERENCES connections(workspace_id,id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE policy_versions (
  id TEXT PRIMARY KEY, retailer_id TEXT NOT NULL REFERENCES retailers(id), country TEXT NOT NULL,
  effective_at TEXT NOT NULL, reviewed_at TEXT, source_url TEXT NOT NULL, review_status TEXT NOT NULL,
  conditions_json TEXT NOT NULL CHECK(json_valid(conditions_json))
);
CREATE TABLE deadlines (
  workspace_id TEXT, item_id TEXT, policy_id TEXT REFERENCES policy_versions(id), due_at TEXT NOT NULL,
  PRIMARY KEY(workspace_id,item_id,policy_id),
  FOREIGN KEY(workspace_id,item_id) REFERENCES order_items(workspace_id,id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE documents (
  workspace_id TEXT, id TEXT, order_id TEXT NOT NULL, private_object_key TEXT NOT NULL UNIQUE,
  PRIMARY KEY(workspace_id,id),
  FOREIGN KEY(workspace_id,order_id) REFERENCES orders(workspace_id,id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE warranties (
  workspace_id TEXT, id TEXT, item_id TEXT NOT NULL, source TEXT NOT NULL, expires_at TEXT,
  PRIMARY KEY(workspace_id,id),
  FOREIGN KEY(workspace_id,item_id) REFERENCES order_items(workspace_id,id) ON DELETE CASCADE
) WITHOUT ROWID;
CREATE TABLE audit_events (
  workspace_id TEXT REFERENCES workspaces(id) ON DELETE CASCADE, id TEXT, actor_id TEXT,
  action TEXT NOT NULL, occurred_at TEXT NOT NULL, PRIMARY KEY(workspace_id,id)
) WITHOUT ROWID;
