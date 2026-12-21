# 源码归档生成说明

本目录托管 Vela 的完整源代码归档，随前端构建自动进入 `web/dist/downloads/`，
即线上演示站的 `/downloads/index.html` 下载页（静态服务不解析子目录 index，需带文件名）。

归档**不进入 Git 源码包自身**（避免循环包含），由以下命令在仓库根目录生成后
拷贝到本目录：

```bash
# tar.gz
tar -czf vela-source.tar.gz --transform 's,^\./,vela-source/,' -C <仓库根目录> \
  --exclude='./node_modules' --exclude='./dist' --exclude='./agent/dist' \
  --exclude='./agent/node_modules' --exclude='./web/dist' --exclude='./web/node_modules' \
  --exclude='*.log' --exclude='./.sea' \
  --exclude='./web/public/downloads/vela-source.zip' \
  --exclude='./web/public/downloads/vela-source.tar.gz' \
  --exclude='./web/public/downloads/vela-source.SHA256SUMS' .

# zip（先删除旧包：zip 为增量更新，残留旧条目）
rm -f vela-source.zip && (cd <解压目录> && zip -qr vela-source.zip vela-source)

# 校验和
sha256sum vela-source.tar.gz vela-source.zip > vela-source.SHA256SUMS
```

其中 `<仓库根目录>` 为项目根，`<解压目录>` 为 tar.gz 的解压目录（zip 从解压内容打包，
避免 tar 的路径变换差异）。生成后将三个文件复制到本目录即可。
