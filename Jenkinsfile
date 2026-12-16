pipeline {
    agent any

    options {
        timeout(time: 30, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '15'))
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
        timestamps()
    }

    environment {
        REGISTRY   = 'docker.io'
        IMAGE_NAME = 'choubidouausucre/demo-api'
        // cache npm dans l'espace de travail : l'utilisateur du conteneur node n'a pas de HOME inscriptible
        npm_config_cache = "${WORKSPACE}/.npm"
        JEST_JUNIT_OUTPUT_DIR  = 'reports'
        JEST_JUNIT_OUTPUT_NAME = 'junit.xml'
    }

    stages {
        stage('Checkout') {
            steps {
                script {
                    // checkout scm réutilise la configuration du job Multibranch
                    def scmVars = checkout scm
                    // IMAGE_TAG = <numéro de build>-<7 premiers caractères du commit>
                    env.IMAGE_TAG = "${env.BUILD_NUMBER}-${scmVars.GIT_COMMIT.substring(0, 7)}"
                }
                echo "Image construite : ${IMAGE_NAME}:${IMAGE_TAG} (branche ${env.BRANCH_NAME})"
            }
        }

        stage('Install') {
            agent { docker { image 'node:22-alpine'; reuseNode true } }
            steps {
                sh 'npm ci'
            }
        }

        // Bonus : lint et tests en parallèle, chacun dans un conteneur node:22-alpine éphémère
        stage('Lint & Tests') {
            parallel {
                stage('Lint') {
                    agent { docker { image 'node:22-alpine'; reuseNode true } }
                    steps {
                        sh 'npm run lint'
                    }
                }
                stage('Tests') {
                    agent { docker { image 'node:22-alpine'; reuseNode true } }
                    steps {
                        sh 'npm test -- --reporters=default --reporters=jest-junit'
                    }
                    post {
                        // publié même si un test échoue
                        always {
                            junit testResults: 'reports/junit.xml', allowEmptyResults: true
                        }
                    }
                }
            }
        }

        stage('Build image') {
            steps {
                sh 'docker build -t $IMAGE_NAME:$IMAGE_TAG .'
            }
        }

        stage('Scan sécurité') {
            steps {
                // --exit-code 1 : le pipeline échoue si Trivy trouve une CVE CRITICAL
                sh '''
                    docker run --rm \
                      -v /var/run/docker.sock:/var/run/docker.sock \
                      -v trivy-cache:/root/.cache/ \
                      aquasec/trivy:latest image \
                      --no-progress --exit-code 1 --severity CRITICAL \
                      $IMAGE_NAME:$IMAGE_TAG
                '''
            }
        }

        stage('Push') {
            when { branch 'main' }
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub-creds',
                                                  usernameVariable: 'REG_USER',
                                                  passwordVariable: 'REG_PASS')]) {
                    sh '''
                        echo "$REG_PASS" | docker login -u "$REG_USER" --password-stdin $REGISTRY
                        docker push $IMAGE_NAME:$IMAGE_TAG
                        docker tag $IMAGE_NAME:$IMAGE_TAG $IMAGE_NAME:latest
                        docker push $IMAGE_NAME:latest
                    '''
                }
            }
        }

        stage('Déploiement recette') {
            when { branch 'main' }
            steps {
                sh '''
                    docker rm -f demo-api-recette || true
                    docker run -d --name demo-api-recette \
                      -p 3001:3000 \
                      -e APP_VERSION=$IMAGE_TAG \
                      --restart unless-stopped \
                      $IMAGE_NAME:$IMAGE_TAG
                '''
            }
        }

        stage('Smoke test') {
            when { branch 'main' }
            steps {
                // 5 essais espacés de 3 s pour laisser l'API démarrer
                retry(5) {
                    sleep(time: 3, unit: 'SECONDS')
                    sh 'docker exec demo-api-recette wget -qO- http://127.0.0.1:3000/health'
                }
            }
        }

        stage('Validation production') {
            when { branch 'main' }
            steps {
                timeout(time: 10, unit: 'MINUTES') {
                    input message: "Déployer ${IMAGE_NAME}:${IMAGE_TAG} en production ?", ok: 'Valider'
                }
                echo "Déploiement production simulé : ${IMAGE_NAME}:${IMAGE_TAG}"
            }
        }
    }

    post {
        always {
            sh 'docker logout $REGISTRY || true'
            cleanWs()
        }
        success {
            echo "SUCCÈS : ${env.JOB_NAME} #${env.BUILD_NUMBER} (${env.IMAGE_TAG}) est passé."
        }
        failure {
            echo "ÉCHEC : ${env.JOB_NAME} #${env.BUILD_NUMBER} a échoué, voir la console et le rapport de tests."
        }
    }
}
