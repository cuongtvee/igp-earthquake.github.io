// Attach source material without letting it overwrite the normalized measurements.
export function dashboardRows(events, sources) {
  const byId = new Map(), byUrl = new Map();
  for (const a of sources) {
    if (a.item_id != null) byId.set(String(a.item_id), a);
    if (a.article_url) byUrl.set(a.article_url, a);
  }
  return events.map(row => {
    const source = byId.get(row.item_id) ?? byUrl.get(row.article_url);
    return {
      event_id: row.event_id, item_id: row.item_id, article_url: row.article_url,
      title: row.title, published_date: row.published_date, source_lines: row.source_lines,
      raw_text: source?.raw_text ?? '', images: source?.images ?? [],
      event: {
        event_time_gmt: row.event_time_utc, event_time_hanoi: row.event_time_hanoi,
        magnitude: row.magnitude, latitude: row.latitude, longitude: row.longitude,
        depth_km: row.depth_km, location_text: row.location_text, risk_level: row.risk_level
      }
    };
  });
}
