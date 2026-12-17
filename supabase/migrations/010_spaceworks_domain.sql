-- 010: SpaceWorks moved to its own domain; the old GitHub Pages URL now returns 404.
UPDATE projects SET live_url = 'https://spaceworkslabs.tech'
WHERE live_url = 'https://spaceworks-labs.github.io/SpaceWorks-Labs-Website/';
