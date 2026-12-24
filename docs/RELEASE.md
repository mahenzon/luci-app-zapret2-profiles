# Release checklist

1. Match the version in `control/control` and both READMEs. Wait for **Build and test** to pass on `master`.
2. Push a new tag for that commit, for example `v1.0.0` for `1.0.0`. Only a new tag creates a draft. Moving a tag or running the workflow manually only builds and tests.
3. Open the draft from the job summary. Check the IPK, ZIP, source archive and `SHA256SUMS`.
4. Click the pencil icon. In **Describe this release**, add the Russian notes first, then English, above the guide links. Click **Save draft**. Publish manually when ready.

A retry of the original tag job can add missing files. It leaves the description, existing files and published releases alone. Use a new version for the next public release.

## Как подготовить выпуск

1. Сверьте номер версии в `control/control` с номерами в русской и английской инструкциях. Дождитесь, пока пройдут проверки в `master`.
2. Поставьте на проверенный коммит новый тег и отправьте его на GitHub. Для версии `1.0.0` нужен тег `v1.0.0`. Перенос тега и ручной запуск сборки не создают черновик.
3. Откройте черновик по ссылке в GitHub Actions. Проверьте IPK, ZIP, архив исходников и `SHA256SUMS`.
4. Нажмите на карандаш. В поле **Describe this release** над ссылками на инструкции добавьте описание сначала на русском, затем на английском. Нажмите **Save draft**. Когда всё будет готово, опубликуйте выпуск вручную.

Если загрузка прервалась, повторно запустите задание для исходного тега. GitHub Actions добавит недостающие файлы. Описание, загруженные файлы и опубликованные выпуски останутся без изменений. Для следующего выпуска выберите новую версию.
