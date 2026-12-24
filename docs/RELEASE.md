# Release checklist

1. Match the version in `control/control` and both READMEs. Wait for **Build and test** to pass on `master`.
2. Push a new tag for that commit, for example `v1.0.0` for `1.0.0`. Only a new tag creates a draft. Moving a tag or running the workflow manually only builds and tests.
3. Open the draft from the job summary. Check the IPK, ZIP, source archive and `SHA256SUMS`. The draft starts with one line of guide links and requirements. Add the Russian notes first, then English, and publish manually.

A retry of the original tag job can add missing files. It leaves the description, existing files and published releases alone. Use a new version for the next public release.

## Как подготовить выпуск

1. Сверьте версию в `control/control` и обеих версиях инструкции. Дождитесь, пока пройдут проверки в `master`.
2. Поставьте на проверенный коммит новый тег и отправьте его на GitHub. Для версии `1.0.0` нужен тег `v1.0.0`. Перенос тега и ручной запуск сборки не создают черновик.
3. Откройте черновик по ссылке в GitHub Actions. Проверьте IPK, ZIP, архив исходников и `SHA256SUMS`. В черновике уже есть строка со ссылками на инструкции и требованиями. Добавьте описание сначала на русском, затем на английском. Опубликуйте выпуск вручную.

Если загрузка прервалась, повторно запустите задание для исходного тега. GitHub Actions добавит недостающие файлы. Описание, загруженные файлы и опубликованные выпуски останутся без изменений. Для следующего выпуска выберите новую версию.
