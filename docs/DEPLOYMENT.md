# Deployment

The site goes to GitHub Pages at `https://splicedock.dev`. The documentation at `https://docs.splicedock.dev`
is a separate Pages site in the `splicedock` repository. Nothing here touches it.

Nothing is published until someone starts the **Deploy** workflow. It runs every CI check first and then
publishes the exact files that were checked.

## The DNS records today

Read from public DNS on 24 December 2026. The name servers are Porkbun's.

| Host | What it answers | What to do with it |
| --- | --- | --- |
| (blank) | the addresses of `pixie.porkbun.com`, Porkbun's parking page | Delete it in step 4 |
| `docs` | `CNAME` to `kamilrybacki.github.io` | **Keep.** The documentation needs it |
| `_github-pages-challenge-kamilrybacki` | `TXT` with a code from GitHub | **Keep.** It proves that the domain is yours |

There is no `www`, `*`, `AAAA`, `CAA` or `MX` record.

## Do these steps in this order

The order matters. A domain that points to GitHub before it is verified and claimed can be taken by someone
else's repository. `.dev` domains only open over HTTPS, so between steps 4 and 5 the address does not open
at all. That can take up to an hour.

### 1. Make Pages available for this repository

On the GitHub Free plan, Pages works only for public repositories. Either make this repository public
(Settings > General > Danger Zone > Change visibility) or use a Pro account.

### 2. Verify the domain

This stops anyone else from using `splicedock.dev` or its subdomains on GitHub Pages. The record for it is
already in the DNS, so most likely there is nothing to do.

Open your profile's **Settings > Pages** (not the repository's settings). If `splicedock.dev` is listed as
verified, go to step 3. If it is not:

1. **Add a domain**, enter `splicedock.dev`, and compare the code GitHub shows with the `TXT` record at Porkbun
   (Domain Management > `splicedock.dev` > DNS). Change the record if they differ.
2. Wait a few minutes, then press **Verify**.

### 3. Set up Pages and publish

1. Repository **Settings > Pages > Build and deployment > Source**: choose **GitHub Actions**.
2. On the same page, **Custom domain**: enter `splicedock.dev` and save. If the field is not there yet, run
   the workflow first and come back. A `CNAME` file is not needed: GitHub ignores it when the source is
   GitHub Actions.
3. **Actions > Deploy > Run workflow**, on `main`.

### 4. Point the domain at GitHub

At Porkbun: Domain Management > `splicedock.dev` > DNS.

Delete one record: the one with a blank host whose answer is `pixie.porkbun.com`, an `ALIAS`. **Do not edit or
delete `docs` or `_github-pages-challenge-kamilrybacki`.**

Then add these. The root of the domain is a blank host. Leave TTL at 600.

| Type | Host | Answer |
| --- | --- | --- |
| A | (blank) | `185.199.108.153` |
| A | (blank) | `185.199.109.153` |
| A | (blank) | `185.199.110.153` |
| A | (blank) | `185.199.111.153` |
| AAAA | (blank) | `2606:50c0:8000::153` |
| AAAA | (blank) | `2606:50c0:8001::153` |
| AAAA | (blank) | `2606:50c0:8002::153` |
| AAAA | (blank) | `2606:50c0:8003::153` |
| CNAME | `www` | `kamilrybacki.github.io` |

- The `www` answer has no `https://` and no repository name.
- Do not use Porkbun's **Quick DNS Config > GitHub** button. It can replace records you want to keep.
- Do not add a `CAA` record. If you ever do, it must allow `letsencrypt.org`.

### 5. Turn on HTTPS

1. Repository **Settings > Pages**: wait until the DNS check is green. GitHub then requests a certificate,
   usually within an hour.
2. Tick **Enforce HTTPS**. The box can take up to 24 hours to become available.

If the certificate is still missing after a day, remove the custom domain, save, enter it again and save.
That starts a new request.

### 6. Check the result

```bash
npm run check:live
```

It looks at DNS, the redirects from `http://` and `www`, the certificate, the 404 page, the files for search
engines, and whether the documentation still answers. By hand:

```bash
dig +short splicedock.dev A
```

```bash
dig +short docs.splicedock.dev CNAME
```

```bash
curl -sI https://splicedock.dev/ | head -1
```

```bash
curl -sI https://www.splicedock.dev/ | grep -i -E '^(HTTP|location)'
```

```bash
echo | openssl s_client -connect splicedock.dev:443 -servername splicedock.dev 2>/dev/null | openssl x509 -noout -issuer -dates -ext subjectAltName
```

Expected: the four A records above, the same `docs` record as before, `200`, a `301` to
`https://splicedock.dev/`, and a certificate from Let's Encrypt for `splicedock.dev`.

### 7. Tell search engines and update the links

- Google Search Console and Bing Webmaster Tools: add `splicedock.dev` and submit
  `https://splicedock.dev/sitemap.xml`.
- In the `splicedock` repository: change the homepage on GitHub, `homepage` in `package.json`, and the
  address of the documentation in `docs/web/config.json`, which still names `kamilrybacki.github.io`. Until
  then the documentation tells search engines that its main address is the old one.

## Publishing changes later

Every change on `main` is published once the checks pass. **Actions > Deploy > Run workflow** publishes again
without a change. A deployment replaces the whole site at once.

To go back to an earlier version, revert the commit and deploy again.

## Limits worth knowing

- Pages allows 1 GB per site and about 100 GB of traffic a month. The site is about 5 MB, mostly recordings.
- Pages sends every file with a ten-minute cache and does not allow custom headers. That is why Lighthouse
  mentions cache lifetimes.

Sources: [custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site),
[domain verification](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages),
[HTTPS](https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https),
[limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits),
[Porkbun DNS](https://kb.porkbun.com/article/54-pointing-your-domain-to-hosting-with-a-records).
