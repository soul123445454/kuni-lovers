const url =
  "https://instagram.fuln6-2.fna.fbcdn.net/v/t51.82787-15/942395789_17984520723135309_1685411050601259416_n.jpg?stp=c160.0.480.480a_dst-jpg_e35_s480x480_tt6&_nc_cat=106&_nc_map=urlgen_bucketless&ccb=7-5&_nc_sid=a54f6b&efg=eyJlZmdfdGFnIjoiYmVzdF9pbWFnZV91cmxnZW4uQ0FST1VTRUxfSVRFTS42NDB4NjQwLkMzIn0%3D&_nc_ohc=lQBZd3ZSeiUQ7kNvwHYTNCq&_nc_oc=AdrlmAsp_cvT3TNVzQ_5ZeFf7LvWgLfJNSmo_z7Ux5-rQd3tHMvaqIViAwYnZvF_Q8bcaHOtzzd9LnFng4lQNH2U&_nc_zt=23&_nc_ht=instagram.fuln6-2.fna&_nc_gid=7U5xOrqEAMB9gJKWy5VDwA&_nc_ss=7b7a8&_nc_ct=FQQ1Ciw8FQoVAgAAAA&oh=00_AQUe3I61uSnIYmEHvOh5EB7VTa7zFKHfbLsKxQZZD2Rr4w&oe=6B1AFA3E&ig_cache_key=MDJSQVF6Qm8zUkt6Z0gwX1EtQUUxN0tJa0hhOGhqRjVnaG03czpjMTYwLjAuNDgwLjQ4MGFfZHN0LWpwZ19lMzVfczQ4MHg0ODBfdHQ2";

for (const [name, headers] of [
  ["plain", {}],
  ["ua", { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36" }],
]) {
  const r = await fetch(url, { headers });
  const b = Buffer.from(await r.arrayBuffer());
  console.log(name, r.status, r.headers.get("content-type"), b.length);
}
